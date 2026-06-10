import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { 
  Users, 
  Plus, 
  FolderPlus, 
  ChevronRight, 
  AlertCircle
} from 'lucide-react'

interface GroupItem {
  id: string
  name: string
  created_at: string
  memberCount: number
  userBalance: number
}

export const Groups: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  
  const [loading, setLoading] = useState(true)
  const [groups, setGroups] = useState<GroupItem[]>([])
  
  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [newGroupName, setNewGroupName] = useState('')
  const [modalLoading, setModalLoading] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    fetchGroups()
  }, [user])

  const fetchGroups = async () => {
    try {
      setLoading(true)

      // 1. Fetch group members for current user
      const { data: memberRows, error: memberError } = await supabase
        .from('group_members')
        .select('group_id, groups(*)')
        .eq('user_id', user!.id)

      if (memberError) throw memberError

      const userGroups = (memberRows || [])
        .map((row: any) => row.groups)
        .filter((g) => g !== null)

      if (userGroups.length === 0) {
        setGroups([])
        setLoading(false)
        return
      }

      const groupIds = userGroups.map(g => g.id)

      // 2. Fetch members count for these groups
      const { data: allMembers, error: membersError } = await supabase
        .from('group_members')
        .select('group_id')
        .in('group_id', groupIds)

      if (membersError) throw membersError

      const memberCounts: Record<string, number> = {}
      allMembers?.forEach((m: any) => {
        memberCounts[m.group_id] = (memberCounts[m.group_id] || 0) + 1
      })

      // 3. Fetch expenses & splits for balance calculations
      const { data: allExpenses, error: expensesError } = await supabase
        .from('expenses')
        .select('*, expense_splits(*)')
        .in('group_id', groupIds)

      if (expensesError) throw expensesError

      // 4. Fetch settlements
      const { data: allSettlements, error: settlementsError } = await supabase
        .from('settlements')
        .select('*')
        .in('group_id', groupIds)

      if (settlementsError) throw settlementsError

      // Calculate balance for each group
      const groupsWithData = userGroups.map((group: any) => {
        let balance = 0

        // Expenses paid by user
        const groupExpenses = (allExpenses || []).filter(e => e.group_id === group.id)
        
        groupExpenses.forEach((exp) => {
          // If user paid, add the amount
          if (exp.paid_by === user!.id) {
            balance += Number(exp.amount)
          }

          // Subtract user's split amount
          const userSplit = (exp.expense_splits || []).find((s: any) => s.user_id === user!.id)
          if (userSplit) {
            balance -= Number(userSplit.amount)
          }
        })

        // Settlements paid/received by user
        const groupSettlements = (allSettlements || []).filter(s => s.group_id === group.id)
        groupSettlements.forEach((set) => {
          if (set.payer_id === user!.id) {
            balance += Number(set.amount)
          }
          if (set.receiver_id === user!.id) {
            balance -= Number(set.amount)
          }
        })

        return {
          id: group.id,
          name: group.name,
          created_at: group.created_at,
          memberCount: memberCounts[group.id] || 0,
          userBalance: Math.round(balance * 100) / 100
        }
      })

      setGroups(groupsWithData)
    } catch (err: any) {
      console.error('Error loading groups:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newGroupName.trim()) return
    setModalLoading(true)
    setModalError(null)

    try {
      // 1. Insert Group
      const { data: newGroup, error: groupErr } = await supabase
        .from('groups')
        .insert({
          name: newGroupName,
          created_by: user!.id
        })
        .select()
        .single()

      if (groupErr) throw groupErr

      // 2. Add creator to Group Members
      const { error: memberErr } = await supabase
        .from('group_members')
        .insert({
          group_id: newGroup.id,
          user_id: user!.id,
          role: 'owner'
        })

      if (memberErr) throw memberErr

      // Reset modal and refresh groups
      setNewGroupName('')
      setIsModalOpen(false)
      fetchGroups()
      
      // Navigate straight to the new group
      navigate(`/group/${newGroup.id}`)

    } catch (err: any) {
      setModalError(err.message || 'An unexpected error occurred.')
    } finally {
      setModalLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="flex justify-between items-center">
          <div className="h-8 bg-white/5 rounded-xl w-1/4" />
          <div className="h-10 bg-white/5 rounded-xl w-32" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="glass-card h-[180px] shimmer" />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            Expense Pools &amp; Groups
          </h1>
          <p className="text-sm text-slate-400">
            Dedicated segments mapping transaction flows across your pods.
          </p>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="bg-white hover:bg-slate-100 text-slate-900 text-xs font-semibold px-4.5 py-3 rounded-xl transition-all shadow-lg shadow-white/5 flex items-center justify-center gap-2 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" /> Create Group Cluster
        </button>
      </div>

      {/* Grid of Groups */}
      {groups.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center border border-dashed border-white/5 rounded-3xl bg-white/[0.01] max-w-2xl mx-auto">
          <div className="w-16 h-16 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-400 mb-4">
            <Users className="w-8 h-8" />
          </div>
          <h2 className="text-lg font-bold text-white mb-1">No group clusters found</h2>
          <p className="text-xs text-slate-500 max-w-md mb-6 leading-relaxed">
            Create an accounting group pod to start adding members, tracking balances, uploading invoices, and simplified clearing vectors.
          </p>
          <button
            onClick={() => setIsModalOpen(true)}
            className="bg-white hover:bg-slate-100 text-slate-900 text-xs font-bold px-5 py-3 rounded-xl transition-all cursor-pointer shadow-lg shadow-white/5"
          >
            Create Your First Group
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {groups.map((group) => {
            const isOwed = group.userBalance > 0
            const isOwe = group.userBalance < 0

            return (
              <div
                key={group.id}
                onClick={() => navigate(`/group/${group.id}`)}
                className="glass-card p-6 cursor-pointer flex flex-col justify-between h-[190px] relative overflow-hidden group glass-card-hover"
              >
                <div>
                  <div className="flex justify-between items-start mb-4">
                    <div className="w-10 h-10 rounded-xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center text-violet-400">
                      <Users className="w-5 h-5" />
                    </div>
                    <span className={`text-[10px] uppercase font-bold tracking-widest px-2.5 py-1 rounded-full border ${
                      isOwed 
                        ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' 
                        : isOwe 
                        ? 'bg-rose-500/10 border-rose-500/20 text-rose-400' 
                        : 'bg-white/5 border-white/10 text-slate-400'
                    }`}>
                      {isOwed ? 'Receivable' : isOwe ? 'Payable' : 'Settled'}
                    </span>
                  </div>
                  
                  <h3 className="text-base font-bold text-white tracking-tight group-hover:text-violet-400 transition-colors line-clamp-1">
                    {group.name}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    {group.memberCount} member{group.memberCount !== 1 ? 's' : ''} in pod
                  </p>
                </div>
                
                <div className="flex items-center justify-between pt-4 border-t border-white/5 mt-auto">
                  <span className="text-xs text-slate-500 flex items-center gap-1">
                    Enter view <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                  <span className={`text-xs font-bold font-mono ${
                    isOwed ? 'text-emerald-400' : isOwe ? 'text-rose-400' : 'text-slate-400'
                  }`}>
                    {isOwed ? `+$${group.userBalance.toFixed(2)}` : isOwe ? `-$${Math.abs(group.userBalance).toFixed(2)}` : '$0.00'}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Create Group Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md bg-black/50">
          <div className="glass-card w-full max-w-md p-6 relative overflow-hidden shadow-2xl">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h2 className="text-lg font-semibold text-white tracking-tight flex items-center gap-2">
                  <FolderPlus className="w-5 h-5 text-violet-400" />
                  Initiate Group Pod
                </h2>
                <p className="text-xs text-slate-400">Create a new segregated billing cluster.</p>
              </div>
              <button
                onClick={() => {
                  setIsModalOpen(false)
                  setModalError(null)
                }}
                className="text-slate-400 hover:text-white font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {modalError && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm mb-4">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <p>{modalError}</p>
              </div>
            )}

            <form onSubmit={handleCreateGroup} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                  Group Cluster Name
                </label>
                <input
                  type="text"
                  required
                  className="w-full glass-input px-3.5 py-2.5 text-sm"
                  placeholder="e.g. Kyoto Architecture Summit"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
                >
                  Abort
                </button>
                <button
                  type="submit"
                  disabled={modalLoading || !newGroupName.trim()}
                  className="bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-900 text-xs font-semibold px-4 py-2.5 rounded-xl transition-all cursor-pointer"
                >
                  {modalLoading ? 'Creating...' : 'Launch Pod'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
