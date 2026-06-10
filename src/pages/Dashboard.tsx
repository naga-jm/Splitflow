import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { 
  TrendingUp, 
  ArrowDownLeft, 
  ArrowUpRight, 
  ChevronRight, 
  DollarSign,
  Plus,
  Users,
  Calendar,
  Sparkles,
  ArrowRight
} from 'lucide-react'

interface GroupData {
  id: string
  name: string
  created_at: string
}

interface SimplifiedDebt {
  groupId: string
  groupName: string
  fromId: string
  fromName: string
  toId: string
  toName: string
  amount: number
}

interface ActivityItem {
  id: string
  type: 'expense' | 'settlement'
  title: string
  groupName: string
  groupId: string
  amount: number
  primaryUser: string
  secondaryUser?: string
  date: string
  iconType: string
}

export const Dashboard: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [groups, setGroups] = useState<GroupData[]>([])
  
  // Dashboard Aggregates
  const [netBalance, setNetBalance] = useState(0)
  const [youOwe, setYouOwe] = useState(0)
  const [youAreOwed, setYouAreOwed] = useState(0)
  
  const [myDebts, setMyDebts] = useState<SimplifiedDebt[]>([])
  const [recentActivities, setRecentActivities] = useState<ActivityItem[]>([])

  useEffect(() => {
    if (!user) return
    fetchDashboardData()
  }, [user])

  const fetchDashboardData = async () => {
    try {
      setLoading(true)
      
      // 1. Fetch groups that current user belongs to
      const { data: memberRows, error: memberError } = await supabase
        .from('group_members')
        .select('group_id, groups(*)')
        .eq('user_id', user!.id)

      if (memberError) throw memberError

      const userGroups = (memberRows || [])
        .map((row: any) => row.groups)
        .filter((g) => g !== null) as GroupData[]
      
      setGroups(userGroups)

      if (userGroups.length === 0) {
        setNetBalance(0)
        setYouOwe(0)
        setYouAreOwed(0)
        setMyDebts([])
        setRecentActivities([])
        setLoading(false)
        return
      }

      const groupIds = userGroups.map(g => g.id)

      // 2. Fetch all members of these groups
      const { data: allMembers, error: membersError } = await supabase
        .from('group_members')
        .select('group_id, user_id, profiles(name, email)')
        .in('group_id', groupIds)

      if (membersError) throw membersError

      // Create a map of profiles by user_id
      const memberMap: Record<string, string> = {}
      allMembers?.forEach((m: any) => {
        if (m.profiles) {
          memberMap[m.user_id] = m.profiles.name
        }
      })

      // 3. Fetch all expenses in these groups
      const { data: allExpenses, error: expensesError } = await supabase
        .from('expenses')
        .select('*, expense_splits(*)')
        .in('group_id', groupIds)

      if (expensesError) throw expensesError

      // 4. Fetch all settlements in these groups
      const { data: allSettlements, error: settlementsError } = await supabase
        .from('settlements')
        .select('*')
        .in('group_id', groupIds)

      if (settlementsError) throw settlementsError

      // Process balances for each group
      let aggregatedOwe = 0
      let aggregatedOwed = 0
      const debtsList: SimplifiedDebt[] = []

      userGroups.forEach((group) => {
        // Find group members
        const groupMemberIds = (allMembers || [])
          .filter((m: any) => m.group_id === group.id)
          .map((m: any) => m.user_id)

        // Initialize balances for each group member
        const netBalances: Record<string, number> = {}
        groupMemberIds.forEach(id => {
          netBalances[id] = 0
        })

        // Add expenses paid and subtract splits owed
        const groupExpenses = (allExpenses || []).filter(e => e.group_id === group.id)
        groupExpenses.forEach((exp) => {
          const payerId = exp.paid_by
          const splits = exp.expense_splits || []

          if (netBalances[payerId] !== undefined) {
            netBalances[payerId] += Number(exp.amount)
          }

          splits.forEach((split: any) => {
            const splitUserId = split.user_id
            if (netBalances[splitUserId] !== undefined) {
              netBalances[splitUserId] -= Number(split.amount)
            }
          })
        })

        // Add settlements sent and subtract settlements received
        const groupSettlements = (allSettlements || []).filter(s => s.group_id === group.id)
        groupSettlements.forEach((set) => {
          const payerId = set.payer_id
          const receiverId = set.receiver_id
          
          if (netBalances[payerId] !== undefined) {
            netBalances[payerId] += Number(set.amount)
          }
          if (netBalances[receiverId] !== undefined) {
            netBalances[receiverId] -= Number(set.amount)
          }
        })

        // Simplify debts for this group
        const creditors: { id: string; balance: number }[] = []
        const debtors: { id: string; balance: number }[] = []

        Object.keys(netBalances).forEach((memberId) => {
          const bal = netBalances[memberId]
          // Round to 2 decimal places to avoid float precision issues
          const roundedBal = Math.round(bal * 100) / 100
          if (roundedBal > 0.01) {
            creditors.push({ id: memberId, balance: roundedBal })
          } else if (roundedBal < -0.01) {
            debtors.push({ id: memberId, balance: roundedBal })
          }
        })

        // Sort
        creditors.sort((a, b) => b.balance - a.balance) // descending
        debtors.sort((a, b) => a.balance - b.balance)    // ascending (most negative first)

        let cIdx = 0
        let dIdx = 0

        while (cIdx < creditors.length && dIdx < debtors.length) {
          const creditor = creditors[cIdx]
          const debtor = debtors[dIdx]

          const debtAmount = Math.abs(debtor.balance)
          const creditAmount = creditor.balance
          const settleAmount = Math.min(debtAmount, creditAmount)

          const roundedSettle = Math.round(settleAmount * 100) / 100
          if (roundedSettle > 0.01) {
            debtsList.push({
              groupId: group.id,
              groupName: group.name,
              fromId: debtor.id,
              fromName: memberMap[debtor.id] || 'Unknown',
              toId: creditor.id,
              toName: memberMap[creditor.id] || 'Unknown',
              amount: roundedSettle
            })
          }

          debtor.balance += settleAmount
          creditor.balance -= settleAmount

          if (Math.abs(debtor.balance) < 0.01) dIdx++
          if (Math.abs(creditor.balance) < 0.01) cIdx++
        }
      })

      // Calculate totals for current user
      let myNet = 0
      debtsList.forEach((debt) => {
        if (debt.fromId === user!.id) {
          aggregatedOwe += debt.amount
        }
        if (debt.toId === user!.id) {
          aggregatedOwed += debt.amount
        }
      })
      myNet = aggregatedOwed - aggregatedOwe

      setYouOwe(aggregatedOwe)
      setYouAreOwed(aggregatedOwed)
      setNetBalance(myNet)

      // Filter simplified debts to only include the ones involving the current user
      const filteredDebts = debtsList.filter(d => d.fromId === user!.id || d.toId === user!.id)
      setMyDebts(filteredDebts)

      // Create Recent Activities Timeline (combining expenses and settlements across all groups)
      const recentExpenses = (allExpenses || []).map((exp) => ({
        id: exp.id,
        type: 'expense' as const,
        title: exp.title,
        groupName: userGroups.find(g => g.id === exp.group_id)?.name || 'Group',
        groupId: exp.group_id,
        amount: Number(exp.amount),
        primaryUser: memberMap[exp.paid_by] || 'Someone',
        date: exp.created_at,
        iconType: 'expense'
      }))

      const recentSets = (allSettlements || []).map((set) => ({
        id: set.id,
        type: 'settlement' as const,
        title: 'Settled Balance',
        groupName: userGroups.find(g => g.id === set.group_id)?.name || 'Group',
        groupId: set.group_id,
        amount: Number(set.amount),
        primaryUser: memberMap[set.payer_id] || 'Someone',
        secondaryUser: memberMap[set.receiver_id] || 'Someone',
        date: set.created_at,
        iconType: 'settlement'
      }))

      // Combine and sort by date descending, take top 6
      const combinedActivities = [...recentExpenses, ...recentSets]
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, 6) as ActivityItem[]

      setRecentActivities(combinedActivities)

    } catch (err: any) {
      console.error('Error fetching dashboard data:', err)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        {/* Header skeleton */}
        <div className="h-8 bg-white/5 rounded-xl w-1/3 mb-6" />
        
        {/* Metrics Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="glass-card p-6 h-[120px] relative overflow-hidden shimmer" />
          ))}
        </div>

        {/* Content columns */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 glass-card p-6 h-[400px] shimmer" />
          <div className="glass-card p-6 h-[400px] shimmer" />
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Welcome header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            Asset Vault Overview
            <Sparkles className="w-5 h-5 text-violet-400 fill-violet-400/10" />
          </h1>
          <p className="text-sm text-slate-400">
            Real-time simplified clearing pipelines for your groups.
          </p>
        </div>
        <button
          onClick={() => navigate('/groups')}
          className="bg-white hover:bg-slate-100 text-slate-900 text-xs font-semibold px-4.5 py-3 rounded-xl transition-all shadow-lg shadow-white/5 flex items-center justify-center gap-2 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" /> Manage Pools
        </button>
      </div>

      {/* Financial Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        
        {/* Net Balance */}
        <div className="glass-card p-6 flex flex-col justify-between min-h-[120px] relative overflow-hidden">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
              Net Balance
            </span>
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center border ${
              netBalance >= 0 
                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                : 'bg-rose-500/10 border-rose-500/20 text-rose-400'
            }`}>
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className={`text-3xl font-bold tracking-tight ${
              netBalance >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}>
              {netBalance >= 0 ? '+' : ''}${Math.abs(netBalance).toFixed(2)}
            </h3>
            <p className="text-[11px] text-slate-400 mt-1">
              Across {groups.length} financial clusters
            </p>
          </div>
        </div>

        {/* You Are Owed */}
        <div className="glass-card p-6 flex flex-col justify-between min-h-[120px] relative overflow-hidden">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
              Total Owed to You
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-3xl font-bold tracking-tight text-white">
              ${youAreOwed.toFixed(2)}
            </h3>
            <p className="text-[11px] text-slate-400 mt-1">
              Outstanding receivables
            </p>
          </div>
        </div>

        {/* You Owe */}
        <div className="glass-card p-6 flex flex-col justify-between min-h-[120px] relative overflow-hidden">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
              Total You Owe
            </span>
            <div className="w-8 h-8 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-3xl font-bold tracking-tight text-rose-400">
              ${youOwe.toFixed(2)}
            </h3>
            <p className="text-[11px] text-slate-400 mt-1">
              Open settlement pipelines
            </p>
          </div>
        </div>
      </div>

      {/* Main Grid: Activity Log vs. Vector Clears */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Recent Activity Log */}
        <div className="lg:col-span-2 space-y-6">
          <div className="glass-card p-6">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h2 className="text-lg font-semibold text-white tracking-tight">Recent Activity Log</h2>
                <p className="text-xs text-slate-400">Ledger entries sorted chronologically</p>
              </div>
              <button
                onClick={() => navigate('/groups')}
                className="text-xs text-slate-400 hover:text-white transition-colors flex items-center gap-1 cursor-pointer"
              >
                View groups <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {recentActivities.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center border border-dashed border-white/5 rounded-2xl bg-white/[0.01]">
                <Calendar className="w-8 h-8 text-slate-500 mb-3" />
                <p className="text-sm text-slate-300 font-semibold mb-1">No transaction records</p>
                <p className="text-xs text-slate-500">Your groups haven't logged any expenses yet.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {recentActivities.map((act) => (
                  <div
                    key={act.id}
                    onClick={() => navigate(`/group/${act.groupId}`)}
                    className="flex items-center justify-between p-3.5 rounded-xl bg-white/[0.01] border border-white/[0.04] hover:bg-white/[0.03] transition-all duration-150 cursor-pointer group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                        act.type === 'expense'
                          ? 'bg-purple-500/10 border-purple-500/20 text-purple-400'
                          : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                      }`}>
                        <DollarSign className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-semibold text-white group-hover:text-violet-400 transition-colors truncate">
                          {act.title}
                        </h4>
                        <p className="text-xs text-slate-400 truncate">
                          {act.type === 'expense' ? (
                            <span>Paid by <strong className="text-slate-300">{act.primaryUser}</strong> • {act.groupName}</span>
                          ) : (
                            <span><strong className="text-slate-300">{act.primaryUser}</strong> paid <strong className="text-slate-300">{act.secondaryUser}</strong> • {act.groupName}</span>
                          )}
                        </p>
                      </div>
                    </div>
                    
                    <div className="text-right shrink-0">
                      <p className={`text-sm font-semibold ${
                        act.type === 'expense' 
                          ? 'text-white' 
                          : 'text-emerald-400'
                      }`}>
                        ${act.amount.toFixed(2)}
                      </p>
                      <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                        {new Date(act.date).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Clearing Vector (Owe and Owed details) */}
        <div className="space-y-6">
          <div className="glass-card p-6">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4">
              Clearing Vectors
            </h3>
            
            {myDebts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center bg-white/[0.01] border border-dashed border-white/5 rounded-2xl">
                <Users className="w-7 h-7 text-slate-500 mb-2" />
                <p className="text-xs text-slate-400 font-semibold mb-0.5">All accounts clear</p>
                <p className="text-[10px] text-slate-500">You are fully settled up!</p>
              </div>
            ) : (
              <div className="space-y-4">
                {myDebts.map((debt, idx) => {
                  const isIOWe = debt.fromId === user!.id
                  return (
                    <div 
                      key={idx} 
                      onClick={() => navigate(`/group/${debt.groupId}`)}
                      className="p-3 rounded-xl bg-white/[0.01] border border-white/[0.03] hover:bg-white/[0.03] transition-all cursor-pointer"
                    >
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide truncate max-w-[120px]">
                          {debt.groupName}
                        </span>
                        <span className={`font-bold font-mono text-xs ${isIOWe ? 'text-rose-400' : 'text-emerald-400'}`}>
                          {isIOWe ? '-' : '+'}${debt.amount.toFixed(2)}
                        </span>
                      </div>
                      
                      <div className="flex items-center gap-2 text-xs text-slate-300">
                        <span className={isIOWe ? 'font-semibold text-white' : ''}>
                          {isIOWe ? 'You' : debt.fromName}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span className={!isIOWe ? 'font-semibold text-white' : ''}>
                          {isIOWe ? debt.toName : 'You'}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  )
}
