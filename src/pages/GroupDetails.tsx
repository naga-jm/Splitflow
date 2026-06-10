import React, { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { 
  ArrowLeft, 
  Users, 
  Plus, 
  UploadCloud, 
  DollarSign, 
  AlertCircle, 
  CheckCircle,
  FileText,
  ArrowRight,
  Receipt
} from 'lucide-react'

interface GroupInfo {
  id: string
  name: string
  created_by: string
  created_at: string
}

interface MemberInfo {
  user_id: string
  role: string
  name: string
  email: string
  public_id: string
  avatar_url: string | null
}

interface ExpenseItem {
  id: string
  title: string
  amount: number
  paid_by: string
  paid_by_name: string
  receipt_url: string | null
  notes: string | null
  created_at: string
}

interface SettlementItem {
  id: string
  payer_id: string
  payer_name: string
  receiver_id: string
  receiver_name: string
  amount: number
  created_at: string
}

interface SimplifiedDebt {
  fromId: string
  fromName: string
  toId: string
  toName: string
  amount: number
}

export const GroupDetails: React.FC = () => {
  const { id: groupId } = useParams<{ id: string }>()
  const { user } = useAuth()
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [group, setGroup] = useState<GroupInfo | null>(null)
  const [members, setMembers] = useState<MemberInfo[]>([])
  const [expenses, setExpenses] = useState<ExpenseItem[]>([])
  const [settlements, setSettlements] = useState<SettlementItem[]>([])
  const [netBalances, setNetBalances] = useState<Record<string, number>>({})
  const [simplifiedDebts, setSimplifiedDebts] = useState<SimplifiedDebt[]>([])

  // Add Member by Public ID state
  const [searchPublicId, setSearchPublicId] = useState('')
  const [addMemberLoading, setAddMemberLoading] = useState(false)
  const [addMemberSuccess, setAddMemberSuccess] = useState<string | null>(null)
  const [addMemberError, setAddMemberError] = useState<string | null>(null)

  // Add Expense modal state
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false)
  const [expTitle, setExpTitle] = useState('')
  const [expAmount, setExpAmount] = useState('')
  const [expPaidBy, setExpPaidBy] = useState('')
  const [expSplitMethod, setExpSplitMethod] = useState<'equal' | 'percentage' | 'exact'>('equal')
  const [expNotes, setExpNotes] = useState('')
  const [expFile, setExpFile] = useState<File | null>(null)
  const [expenseLoading, setExpenseLoading] = useState(false)
  const [expenseError, setExpenseError] = useState<string | null>(null)

  // Custom splits selection (state mapping member user_id to status or custom inputs)
  const [selectedSplits, setSelectedSplits] = useState<Record<string, boolean>>({})
  const [splitPercentages, setSplitPercentages] = useState<Record<string, string>>({})
  const [splitExactAmounts, setSplitExactAmounts] = useState<Record<string, string>>({})

  // Record Settlement modal state
  const [isSettleModalOpen, setIsSettleModalOpen] = useState(false)
  const [settlePayer, setSettlePayer] = useState('')
  const [settleReceiver, setSettleReceiver] = useState('')
  const [settleAmount, setSettleAmount] = useState('')
  const [settleLoading, setSettleLoading] = useState(false)
  const [settleError, setSettleError] = useState<string | null>(null)

  useEffect(() => {
    if (!groupId || !user) return
    fetchGroupDetails()
  }, [groupId, user])

  // Reset split states whenever members change or expense modal opens
  useEffect(() => {
    if (members.length > 0) {
      const initialSelected: Record<string, boolean> = {}
      const initialPct: Record<string, string> = {}
      const initialExact: Record<string, string> = {}
      
      members.forEach((m) => {
        initialSelected[m.user_id] = true
        initialPct[m.user_id] = ''
        initialExact[m.user_id] = ''
      })

      setSelectedSplits(initialSelected)
      setSplitPercentages(initialPct)
      setSplitExactAmounts(initialExact)
      
      // Default paid_by to current user if they are a member
      if (members.some(m => m.user_id === user!.id)) {
        setExpPaidBy(user!.id)
      } else if (members.length > 0) {
        setExpPaidBy(members[0].user_id)
      }
    }
  }, [members])

  const fetchGroupDetails = async () => {
    try {
      setLoading(true)

      // 1. Fetch group info
      const { data: groupData, error: groupError } = await supabase
        .from('groups')
        .select('*')
        .eq('id', groupId!)
        .single()

      if (groupError) {
        console.error('Group fetch error:', groupError)
        navigate('/groups')
        return
      }
      setGroup(groupData as GroupInfo)

      // 2. Fetch group members (with profile details)
      const { data: memberRows, error: membersError } = await supabase
        .from('group_members')
        .select('*, profiles(*)')
        .eq('group_id', groupId!)

      if (membersError) throw membersError

      const memberList: MemberInfo[] = (memberRows || []).map((m: any) => ({
        user_id: m.user_id,
        role: m.role,
        name: m.profiles?.name || 'Unknown User',
        email: m.profiles?.email || '',
        public_id: m.profiles?.public_id || '------',
        avatar_url: m.profiles?.avatar_url || null
      }))

      setMembers(memberList)
      
      const userIsMember = memberList.some(m => m.user_id === user!.id)
      if (!userIsMember) {
        navigate('/groups')
        return
      }

      // Create member map for quick name lookups
      const memberNames: Record<string, string> = {}
      memberList.forEach((m) => {
        memberNames[m.user_id] = m.name
      })

      // 3. Fetch expenses
      const { data: expenseRows, error: expensesError } = await supabase
        .from('expenses')
        .select('*, expense_splits(*)')
        .eq('group_id', groupId!)
        .order('created_at', { ascending: false })

      if (expensesError) throw expensesError

      const expenseList: ExpenseItem[] = (expenseRows || []).map((e: any) => ({
        id: e.id,
        title: e.title,
        amount: Number(e.amount),
        paid_by: e.paid_by,
        paid_by_name: memberNames[e.paid_by] || 'Unknown User',
        receipt_url: e.receipt_url,
        notes: e.notes,
        created_at: e.created_at
      }))
      setExpenses(expenseList)

      // 4. Fetch settlements
      const { data: settlementRows, error: settlementsError } = await supabase
        .from('settlements')
        .select('*')
        .eq('group_id', groupId!)
        .order('created_at', { ascending: false })

      if (settlementsError) throw settlementsError

      const settlementList: SettlementItem[] = (settlementRows || []).map((s: any) => ({
        id: s.id,
        payer_id: s.payer_id,
        payer_name: memberNames[s.payer_id] || 'Unknown User',
        receiver_id: s.receiver_id,
        receiver_name: memberNames[s.receiver_id] || 'Unknown User',
        amount: Number(s.amount),
        created_at: s.created_at
      }))
      setSettlements(settlementList)

      // 5. Calculate net balances
      const balances: Record<string, number> = {}
      memberList.forEach((m) => {
        balances[m.user_id] = 0
      })

      // Sum up expense payouts and splits
      expenseRows?.forEach((exp: any) => {
        const payer = exp.paid_by
        if (balances[payer] !== undefined) {
          balances[payer] += Number(exp.amount)
        }
        
        exp.expense_splits?.forEach((split: any) => {
          const splitUser = split.user_id
          if (balances[splitUser] !== undefined) {
            balances[splitUser] -= Number(split.amount)
          }
        })
      })

      // Sum up settlements
      settlementRows?.forEach((set: any) => {
        const payer = set.payer_id
        const receiver = set.receiver_id
        if (balances[payer] !== undefined) {
          balances[payer] += Number(set.amount)
        }
        if (balances[receiver] !== undefined) {
          balances[receiver] -= Number(set.amount)
        }
      })

      setNetBalances(balances)

      // 6. Simplify debts (Greedy algorithm)
      const creditors: { id: string; name: string; balance: number }[] = []
      const debtors: { id: string; name: string; balance: number }[] = []

      Object.keys(balances).forEach((mId) => {
        const bal = Math.round(balances[mId] * 100) / 100
        const mName = memberNames[mId] || 'Unknown User'
        if (bal > 0.01) {
          creditors.push({ id: mId, name: mName, balance: bal })
        } else if (bal < -0.01) {
          debtors.push({ id: mId, name: mName, balance: bal })
        }
      })

      creditors.sort((a, b) => b.balance - a.balance)
      debtors.sort((a, b) => a.balance - b.balance)

      let cIdx = 0
      let dIdx = 0
      const simplified: SimplifiedDebt[] = []

      while (cIdx < creditors.length && dIdx < debtors.length) {
        const cred = creditors[cIdx]
        const debt = debtors[dIdx]

        const debtAmt = Math.abs(debt.balance)
        const credAmt = cred.balance
        const settleAmt = Math.min(debtAmt, credAmt)

        const roundedSettle = Math.round(settleAmt * 100) / 100
        if (roundedSettle > 0.01) {
          simplified.push({
            fromId: debt.id,
            fromName: debt.name,
            toId: cred.id,
            toName: cred.name,
            amount: roundedSettle
          })
        }

        debt.balance += settleAmt
        cred.balance -= settleAmt

        if (Math.abs(debt.balance) < 0.01) dIdx++
        if (Math.abs(cred.balance) < 0.01) cIdx++
      }

      setSimplifiedDebts(simplified)

    } catch (err: any) {
      console.error('Error fetching group details:', err)
    } finally {
      setLoading(false)
    }
  }

  // Add Member by Public ID
  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault()
    const pId = searchPublicId.trim().toUpperCase()
    if (!pId) return

    setAddMemberLoading(true)
    setAddMemberError(null)
    setAddMemberSuccess(null)

    try {
      // 1. Search for profile by public_id
      const { data: searchProfile, error: searchError } = await supabase
        .from('profiles')
        .select('*')
        .eq('public_id', pId)
        .maybeSingle()

      if (searchError) throw searchError

      if (!searchProfile) {
        setAddMemberError('User with public ID not found.')
        return
      }

      // Check if user is already a member
      if (members.some((m) => m.user_id === searchProfile.id)) {
        setAddMemberError('User is already a member of this group.')
        return
      }

      // 2. Insert into group_members
      const { error: insertError } = await supabase
        .from('group_members')
        .insert({
          group_id: groupId!,
          user_id: searchProfile.id,
          role: 'member'
        })

      if (insertError) throw insertError

      setAddMemberSuccess(`${searchProfile.name} has been added successfully.`)
      setSearchPublicId('')
      fetchGroupDetails()
      
    } catch (err: any) {
      setAddMemberError(err.message || 'An unexpected error occurred.')
    } finally {
      setAddMemberLoading(false)
    }
  }

  // Handle Add Expense split validation and execution
  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault()
    const totalAmount = parseFloat(expAmount)
    if (!expTitle.trim() || isNaN(totalAmount) || totalAmount <= 0) {
      setExpenseError('Please enter a valid title and amount.')
      return
    }

    const selectedMemberIds = Object.keys(selectedSplits).filter(id => selectedSplits[id])
    if (selectedMemberIds.length === 0) {
      setExpenseError('Please select at least one member to split the expense.')
      return
    }

    setExpenseLoading(true)
    setExpenseError(null)

    try {
      // Compute splits for insertion
      const splitsData: { user_id: string; amount: number }[] = []

      if (expSplitMethod === 'equal') {
        const splitValue = totalAmount / selectedMemberIds.length
        const roundedSplit = Math.round(splitValue * 100) / 100
        
        // Adjust for rounding differences (assign tiny diff to the first selected user)
        let sum = roundedSplit * selectedMemberIds.length
        let difference = Math.round((totalAmount - sum) * 100) / 100

        selectedMemberIds.forEach((id, idx) => {
          let amt = roundedSplit
          if (idx === 0) {
            amt = Math.round((roundedSplit + difference) * 100) / 100
          }
          splitsData.push({ user_id: id, amount: amt })
        })

      } else if (expSplitMethod === 'percentage') {
        let totalPct = 0
        selectedMemberIds.forEach((id) => {
          totalPct += parseFloat(splitPercentages[id] || '0')
        })

        if (Math.abs(totalPct - 100) > 0.01) {
          setExpenseError(`Percentages must sum to exactly 100%. Current sum: ${totalPct}%`)
          setExpenseLoading(false)
          return
        }

        selectedMemberIds.forEach((id) => {
          const pct = parseFloat(splitPercentages[id] || '0')
          const amt = Math.round((totalAmount * (pct / 100)) * 100) / 100
          splitsData.push({ user_id: id, amount: amt })
        })

        // Adjust split differences due to decimal rounding
        const totalSplitSum = splitsData.reduce((acc, curr) => acc + curr.amount, 0)
        const difference = Math.round((totalAmount - totalSplitSum) * 100) / 100
        if (Math.abs(difference) > 0 && splitsData.length > 0) {
          splitsData[0].amount = Math.round((splitsData[0].amount + difference) * 100) / 100
        }

      } else if (expSplitMethod === 'exact') {
        let totalExactSum = 0
        selectedMemberIds.forEach((id) => {
          totalExactSum += parseFloat(splitExactAmounts[id] || '0')
        })

        if (Math.abs(totalExactSum - totalAmount) > 0.01) {
          setExpenseError(`Exact amounts must sum to the total expense value ($${totalAmount.toFixed(2)}). Current sum: $${totalExactSum.toFixed(2)}`)
          setExpenseLoading(false)
          return
        }

        selectedMemberIds.forEach((id) => {
          const amt = parseFloat(splitExactAmounts[id] || '0')
          splitsData.push({ user_id: id, amount: Math.round(amt * 100) / 100 })
        })
      }

      // Receipt Upload handling
      let uploadedReceiptUrl: string | null = null
      if (expFile) {
        const fileExt = expFile.name.split('.').pop()
        const randomName = `${Math.random().toString(36).substring(2, 15)}-${Date.now()}.${fileExt}`
        const filePath = `${groupId}/${randomName}`

        const { error: uploadError } = await supabase.storage
          .from('receipts')
          .upload(filePath, expFile)

        if (uploadError) throw uploadError

        // Get public URL
        const { data: { publicUrl } } = supabase.storage
          .from('receipts')
          .getPublicUrl(filePath)
        
        uploadedReceiptUrl = publicUrl
      }

      // 1. Create Expense
      const { data: newExp, error: expInsertError } = await supabase
        .from('expenses')
        .insert({
          group_id: groupId!,
          title: expTitle,
          amount: totalAmount,
          paid_by: expPaidBy,
          notes: expNotes || null,
          receipt_url: uploadedReceiptUrl
        })
        .select()
        .single()

      if (expInsertError) throw expInsertError

      // 2. Create Splits
      const splitsPayload = splitsData.map((s) => ({
        expense_id: newExp.id,
        user_id: s.user_id,
        amount: s.amount
      }))

      const { error: splitsInsertError } = await supabase
        .from('expense_splits')
        .insert(splitsPayload)

      if (splitsInsertError) throw splitsInsertError

      // Reset Modal & Fetch details
      setIsExpenseModalOpen(false)
      setExpTitle('')
      setExpAmount('')
      setExpNotes('')
      setExpFile(null)
      fetchGroupDetails()

    } catch (err: any) {
      setExpenseError(err.message || 'An unexpected error occurred.')
    } finally {
      setExpenseLoading(false)
    }
  }

  // Record Settlement
  const handleRecordSettlement = async (e: React.FormEvent) => {
    e.preventDefault()
    const amt = parseFloat(settleAmount)
    if (!settlePayer || !settleReceiver || isNaN(amt) || amt <= 0) {
      setSettleError('Please select a payer, a receiver, and a valid amount.')
      return
    }

    if (settlePayer === settleReceiver) {
      setSettleError('Payer and receiver cannot be the same user.')
      return
    }

    setSettleLoading(true)
    setSettleError(null)

    try {
      const { error: settleErr } = await supabase
        .from('settlements')
        .insert({
          group_id: groupId!,
          payer_id: settlePayer,
          receiver_id: settleReceiver,
          amount: amt
        })

      if (settleErr) throw settleErr

      setIsSettleModalOpen(false)
      setSettleAmount('')
      fetchGroupDetails()
      
    } catch (err: any) {
      setSettleError(err.message || 'An unexpected error occurred.')
    } finally {
      setSettleLoading(false)
    }
  }

  // Pre-fill settlement and open modal
  const openPrefilledSettlement = (debt: SimplifiedDebt) => {
    setSettlePayer(debt.fromId)
    setSettleReceiver(debt.toId)
    setSettleAmount(debt.amount.toFixed(2))
    setIsSettleModalOpen(true)
  }

  const myNet = netBalances[user?.id || ''] || 0
  const grossGroupSpend = expenses.reduce((acc, curr) => acc + curr.amount, 0)

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-6 bg-white/5 rounded-xl w-24 mb-2" />
        <div className="h-8 bg-white/5 rounded-xl w-1/2 mb-6" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 glass-card p-6 h-[400px] shimmer" />
          <div className="glass-card p-6 h-[400px] shimmer" />
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div>
        <button
          onClick={() => navigate('/groups')}
          className="text-xs text-slate-400 hover:text-white transition-colors flex items-center gap-1.5 mb-3 cursor-pointer bg-transparent border-none p-0"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Pools
        </button>
        
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white line-clamp-1">
              {group?.name}
            </h1>
            <p className="text-xs text-slate-500 font-mono mt-1 select-all">
              POD ID: {group?.id}
            </p>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => {
                setExpSplitMethod('equal')
                setExpenseError(null)
                setIsExpenseModalOpen(true)
              }}
              className="bg-white hover:bg-slate-100 text-slate-900 text-xs font-semibold px-4 py-2.5 rounded-xl transition-all shadow-lg flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" /> Add Expense
            </button>
            
            <button
              onClick={() => {
                setSettleError(null)
                setIsSettleModalOpen(true)
              }}
              className="bg-white/10 hover:bg-white/15 text-white border border-white/10 text-xs font-semibold px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 cursor-pointer"
            >
              Record Settlement
            </button>
          </div>
        </div>
      </div>

      {/* Main Grid: Info Cards vs. Members Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left main area */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* Balances summary */}
          <div className="glass-card p-6">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4">
              Group Balance Summary
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              
              <div className={`p-4.5 rounded-2xl border ${
                myNet >= 0 
                  ? 'bg-emerald-500/5 border-emerald-500/10 text-emerald-400' 
                  : 'bg-rose-500/5 border-rose-500/10 text-rose-400'
              }`}>
                <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  Your Net receivable yield
                </p>
                <p className="text-2xl font-bold mt-1">
                  {myNet >= 0 ? '+' : ''}${myNet.toFixed(2)}
                </p>
              </div>

              <div className="p-4.5 rounded-2xl bg-white/[0.01] border border-white/[0.04]">
                <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  Total gross group spend
                </p>
                <p className="text-2xl font-bold text-white mt-1">
                  ${grossGroupSpend.toFixed(2)}
                </p>
              </div>
            </div>
          </div>

          {/* Timeline of Expenses & Settlements */}
          <div className="glass-card p-6">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4">
              Expense &amp; Settlement Timeline
            </h3>

            {expenses.length === 0 && settlements.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center border border-dashed border-white/5 rounded-2xl bg-white/[0.01]">
                <Receipt className="w-10 h-10 text-slate-500 mb-3" />
                <p className="text-sm text-slate-300 font-semibold mb-1">Timeline empty</p>
                <p className="text-xs text-slate-500">Add an expense to seed the transaction history.</p>
              </div>
            ) : (
              <div className="relative pl-5 border-l border-white/10 space-y-6 py-2">
                {/* Mix and sort expenses & settlements by date */}
                {[
                  ...expenses.map((e) => ({ ...e, timelineType: 'expense' as const })),
                  ...settlements.map((s) => ({ ...s, timelineType: 'settlement' as const }))
                ]
                  .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                  .map((item: any) => {
                    const isExp = item.timelineType === 'expense'
                    
                    return (
                      <div key={item.id} className="relative group/time">
                        {/* Dot indicator */}
                        <div className={`absolute -left-[30px] top-1 w-4 h-4 rounded-full bg-[#0F172A] border-2 flex items-center justify-center ${
                          isExp 
                            ? 'border-purple-400' 
                            : 'border-emerald-400'
                        }`}>
                          <div className={`w-1.5 h-1.5 rounded-full ${
                            isExp ? 'bg-purple-400/50' : 'bg-emerald-400/50'
                          }`} />
                        </div>

                        <div 
                          onClick={() => {
                            if (isExp) navigate(`/expense/${item.id}`)
                          }}
                          className={`flex items-start justify-between gap-4 p-3.5 rounded-xl border border-white/[0.01] transition-all ${
                            isExp 
                              ? 'hover:bg-white/[0.02] cursor-pointer' 
                              : 'bg-emerald-500/[0.01] border-emerald-500/[0.03]'
                          }`}
                        >
                          <div>
                            <h4 className="text-sm font-semibold text-white group-hover/time:text-violet-400 transition-colors">
                              {item.title || `${item.payer_name} settled balance`}
                            </h4>
                            
                            <p className="text-xs text-slate-400 mt-0.5">
                              {isExp ? (
                                <span>Paid by <strong className="text-slate-300">{item.paid_by_name}</strong></span>
                              ) : (
                                <span><strong className="text-slate-300">{item.payer_name}</strong> sent to <strong className="text-slate-300">{item.receiver_name}</strong></span>
                              )}
                            </p>

                            <div className="flex items-center gap-2 mt-2">
                              <span className="text-[10px] font-mono bg-white/5 px-2 py-0.5 rounded border border-white/5 text-slate-400">
                                {new Date(item.created_at).toLocaleDateString(undefined, {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric'
                                })}
                              </span>
                              
                              {isExp && item.receipt_url && (
                                <span className="text-[10px] text-slate-400 bg-white/5 border border-white/5 px-2 py-0.5 rounded flex items-center gap-1">
                                  <FileText className="w-3 h-3 text-violet-400" /> Invoice
                                </span>
                              )}
                            </div>
                          </div>
                          
                          <span className={`text-sm font-bold ${
                            isExp ? 'text-white' : 'text-emerald-400'
                          }`}>
                            ${item.amount.toFixed(2)}
                          </span>
                        </div>
                      </div>
                    )
                  })}
              </div>
            )}
          </div>
        </div>

        {/* Right column sidebar */}
        <div className="space-y-6">
          
          {/* Member lists */}
          <div className="glass-card p-6">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-violet-400" /> Pod Members
            </h3>

            <div className="space-y-3.5 mb-5">
              {members.map((member) => {
                const bal = netBalances[member.user_id] || 0
                return (
                  <div key={member.user_id} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <img
                        className="w-7 h-7 rounded-full border border-white/10"
                        src={
                          member.avatar_url ||
                          `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(
                            member.name
                          )}`
                        }
                        alt={member.name}
                      />
                      <div className="min-w-0">
                        <span className="text-xs text-white font-semibold truncate block">
                          {member.name} {member.user_id === user?.id ? '(You)' : ''}
                        </span>
                        <span className="text-[9px] text-slate-500 font-mono">
                          ID: {member.public_id}
                        </span>
                      </div>
                    </div>
                    
                    <span className={`text-[10px] font-mono font-bold ${
                      bal > 0 ? 'text-emerald-400' : bal < 0 ? 'text-rose-400' : 'text-slate-500'
                    }`}>
                      {bal > 0 ? `+$${bal.toFixed(2)}` : bal < 0 ? `-$${Math.abs(bal).toFixed(2)}` : '$0.00'}
                    </span>
                  </div>
                )
              })}
            </div>

            {/* Add Member Box */}
            <div className="border-t border-white/5 pt-4 space-y-2.5">
              <label className="block text-xs font-semibold text-slate-400" htmlFor="add-user-field">
                Add Pod Member by Public ID
              </label>
              
              {addMemberSuccess && (
                <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs">
                  {addMemberSuccess}
                </div>
              )}

              {addMemberError && (
                <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                  {addMemberError}
                </div>
              )}

              <form onSubmit={handleAddMember} className="flex gap-2">
                <input
                  type="text"
                  id="add-user-field"
                  required
                  className="flex-1 glass-input px-3 py-1.5 text-xs font-mono"
                  placeholder="e.g. AX7K92"
                  value={searchPublicId}
                  onChange={(e) => setSearchPublicId(e.target.value)}
                />
                <button
                  type="submit"
                  disabled={addMemberLoading || !searchPublicId.trim()}
                  className="bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-900 text-xs font-semibold px-3.5 py-1.5 rounded-xl transition-all cursor-pointer"
                >
                  {addMemberLoading ? 'Adding...' : 'Add'}
                </button>
              </form>
            </div>
          </div>

          {/* Simplified clearing vectors */}
          <div className="glass-card p-6">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4">
              Clearing Channels
            </h3>

            {simplifiedDebts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-6 text-center bg-white/[0.01] border border-dashed border-white/5 rounded-xl">
                <p className="text-xs text-slate-400 font-semibold mb-0.5">Pool is clear</p>
                <p className="text-[10px] text-slate-500">No pending settle vectors.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {simplifiedDebts.map((debt, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-white/[0.01] border border-white/[0.03] hover:bg-white/[0.03] transition-all flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs text-slate-300">
                        <span className="font-semibold text-white truncate max-w-[70px]" title={debt.fromName}>
                          {debt.fromName}
                        </span>
                        <ArrowRight className="w-3 h-3 text-slate-500 shrink-0" />
                        <span className="font-semibold text-white truncate max-w-[70px]" title={debt.toName}>
                          {debt.toName}
                        </span>
                      </div>
                      <span className="text-xs font-bold font-mono text-white">
                        ${debt.amount.toFixed(2)}
                      </span>
                    </div>

                    <button
                      onClick={() => openPrefilledSettlement(debt)}
                      className="w-full text-center bg-white/10 hover:bg-white/15 text-white py-1.5 rounded-lg text-[10px] font-semibold transition-all cursor-pointer"
                    >
                      Record Settlement
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Add Expense Modal */}
      {isExpenseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md bg-black/50 overflow-y-auto">
          <div className="glass-card w-full max-w-xl p-6 md:p-8 relative overflow-hidden shadow-2xl my-8">
            <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-violet-500/20 to-transparent" />
            
            <div className="flex justify-between items-start mb-6">
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
                  <Receipt className="w-5 h-5 text-violet-400" />
                  Initiate Expense Entry
                </h2>
                <p className="text-xs text-slate-400">Add an expense and split it among pod members.</p>
              </div>
              <button
                onClick={() => {
                  setIsExpenseModalOpen(false)
                  setExpenseError(null)
                }}
                className="text-slate-400 hover:text-white font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {expenseError && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm mb-4">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <p>{expenseError}</p>
              </div>
            )}

            <form onSubmit={handleAddExpense} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                    Transaction Header Title
                  </label>
                  <input
                    type="text"
                    required
                    className="w-full glass-input px-3.5 py-2.5 text-sm"
                    placeholder="e.g. Kyoto Summit Catering"
                    value={expTitle}
                    onChange={(e) => setExpTitle(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                    Gross Amount (USD)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    min="0.01"
                    className="w-full glass-input px-3.5 py-2.5 text-sm"
                    placeholder="0.00"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                    Paid By
                  </label>
                  <select
                    className="w-full glass-input px-3.5 py-2.5 text-sm bg-slate-900 border-white/10 text-white"
                    value={expPaidBy}
                    onChange={(e) => setExpPaidBy(e.target.value)}
                  >
                    {members.map((m) => (
                      <option key={m.user_id} value={m.user_id}>
                        {m.name} {m.user_id === user?.id ? '(You)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                    Split Method
                  </label>
                  <select
                    className="w-full glass-input px-3.5 py-2.5 text-sm bg-slate-900 border-white/10 text-white"
                    value={expSplitMethod}
                    onChange={(e) => setExpSplitMethod(e.target.value as any)}
                  >
                    <option value="equal">Equally Distributed Pro-Rata</option>
                    <option value="percentage">Percentage Matrices Segmented</option>
                    <option value="exact">Exact Numeric Fractional Values</option>
                  </select>
                </div>
              </div>

              {/* Members splits editor list */}
              <div className="space-y-3 border-y border-white/5 py-4 max-h-[220px] overflow-y-auto pr-1">
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  Split Participants
                </label>
                
                {members.map((m) => {
                  const isChecked = !!selectedSplits[m.user_id]
                  return (
                    <div key={m.user_id} className="flex items-center justify-between gap-3 text-xs">
                      <label className="flex items-center gap-2 cursor-pointer text-white font-medium">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            setSelectedSplits({
                              ...selectedSplits,
                              [m.user_id]: e.target.checked
                            })
                          }}
                          className="rounded border-white/10 bg-white/5 text-violet-500 focus:ring-0 focus:ring-offset-0 cursor-pointer"
                        />
                        <span>{m.name}</span>
                      </label>

                      {isChecked && (
                        <div className="flex items-center gap-2">
                          {expSplitMethod === 'equal' && (
                            <span className="text-[10px] text-slate-400 bg-white/5 border border-white/5 px-2 py-1 rounded">
                              Equal Split
                            </span>
                          )}

                          {expSplitMethod === 'percentage' && (
                            <div className="relative">
                              <input
                                type="number"
                                required
                                min="0"
                                max="100"
                                step="any"
                                className="w-16 glass-input px-2 py-1 text-xs text-right pr-6"
                                placeholder="0"
                                value={splitPercentages[m.user_id] || ''}
                                onChange={(e) => {
                                  setSplitPercentages({
                                    ...splitPercentages,
                                    [m.user_id]: e.target.value
                                  })
                                }}
                              />
                              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 text-[10px] font-mono">%</span>
                            </div>
                          )}

                          {expSplitMethod === 'exact' && (
                            <div className="relative">
                              <input
                                type="number"
                                required
                                min="0"
                                step="0.01"
                                className="w-20 glass-input pl-5 pr-2 py-1 text-xs text-right"
                                placeholder="0.00"
                                value={splitExactAmounts[m.user_id] || ''}
                                onChange={(e) => {
                                  setSplitExactAmounts({
                                    ...splitExactAmounts,
                                    [m.user_id]: e.target.value
                                  })
                                }}
                              />
                              <DollarSign className="w-3 h-3 text-slate-500 absolute left-2 top-1/2 -translate-y-1/2" />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  Contextual Ledger Metadata Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  className="w-full glass-input px-3.5 py-2.5 text-sm"
                  placeholder="Enter supporting statements, purpose codes..."
                  value={expNotes}
                  onChange={(e) => setExpNotes(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  Invoice Receipt Upload (Optional)
                </label>
                <div className="border border-dashed border-white/10 rounded-xl p-4.5 text-center bg-white/[0.01] hover:bg-white/[0.02] transition-colors relative cursor-pointer">
                  <input
                    type="file"
                    accept=".pdf,image/png,image/jpeg,image/jpg"
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        setExpFile(e.target.files[0])
                      }
                    }}
                  />
                  <UploadCloud className="w-6 h-6 text-slate-400 mx-auto mb-1.5" />
                  <p className="text-xs text-white font-semibold">
                    {expFile ? expFile.name : 'Stream invoice or receipt snapshot'}
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    PDF, PNG, JPG matrices supported up to 25MB
                  </p>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsExpenseModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={expenseLoading}
                  className="bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-900 text-xs font-semibold px-4 py-2.5 rounded-xl transition-all cursor-pointer shadow-lg shadow-white/5"
                >
                  {expenseLoading ? 'Saving Entry...' : 'Commit to Pool'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Settlement Modal */}
      {isSettleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md bg-black/50">
          <div className="glass-card w-full max-w-md p-6 relative overflow-hidden shadow-2xl">
            <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-emerald-500/20 to-transparent" />
            
            <div className="flex justify-between items-center mb-6">
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
                  <CheckCircle className="w-5 h-5 text-emerald-400" />
                  Record Settlement Ledger
                </h2>
                <p className="text-xs text-slate-400">Log a secure balance payoff between members.</p>
              </div>
              <button
                onClick={() => {
                  setIsSettleModalOpen(false)
                  setSettleError(null)
                }}
                className="text-slate-400 hover:text-white font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {settleError && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm mb-4">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <p>{settleError}</p>
              </div>
            )}

            <form onSubmit={handleRecordSettlement} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                    Payer (Sent cash)
                  </label>
                  <select
                    className="w-full glass-input px-3.5 py-2.5 text-sm bg-slate-900 border-white/10 text-white"
                    value={settlePayer}
                    onChange={(e) => setSettlePayer(e.target.value)}
                  >
                    <option value="">Select Payer</option>
                    {members.map((m) => (
                      <option key={m.user_id} value={m.user_id}>
                        {m.name} {m.user_id === user?.id ? '(You)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                    Receiver (Received cash)
                  </label>
                  <select
                    className="w-full glass-input px-3.5 py-2.5 text-sm bg-slate-900 border-white/10 text-white"
                    value={settleReceiver}
                    onChange={(e) => setSettleReceiver(e.target.value)}
                  >
                    <option value="">Select Receiver</option>
                    {members.map((m) => (
                      <option key={m.user_id} value={m.user_id}>
                        {m.name} {m.user_id === user?.id ? '(You)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  Settle Amount (USD)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    required
                    min="0.01"
                    className="w-full glass-input pl-10 pr-3.5 py-2.5 text-sm"
                    placeholder="0.00"
                    value={settleAmount}
                    onChange={(e) => setSettleAmount(e.target.value)}
                  />
                  <DollarSign className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSettleModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={settleLoading || !settlePayer || !settleReceiver || !settleAmount}
                  className="bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-900 text-xs font-semibold px-4 py-2.5 rounded-xl transition-all cursor-pointer shadow-lg shadow-white/5"
                >
                  {settleLoading ? 'Recording...' : 'Commit Settle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  )
}
