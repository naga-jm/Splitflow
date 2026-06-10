import React, { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { 
  ArrowLeft, 
  Calendar, 
  User, 
  FileText, 
  AlertCircle,
  ExternalLink,
  Receipt
} from 'lucide-react'

interface ExpenseInfo {
  id: string
  group_id: string
  title: string
  amount: number
  paid_by: string
  receipt_url: string | null
  notes: string | null
  created_at: string
}

interface SplitItem {
  id: string
  user_id: string
  amount: number
  name: string
  public_id: string
  avatar_url: string | null
}

export const ExpenseDetails: React.FC = () => {
  const { id: expenseId } = useParams<{ id: string }>()
  const { user } = useAuth()
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [expense, setExpense] = useState<ExpenseInfo | null>(null)
  const [splits, setSplits] = useState<SplitItem[]>([])
  const [payerName, setPayerName] = useState('Unknown')
  const [groupName, setGroupName] = useState('Group')

  useEffect(() => {
    if (!expenseId || !user) return
    fetchExpenseDetails()
  }, [expenseId, user])

  const fetchExpenseDetails = async () => {
    try {
      setLoading(true)

      // 1. Fetch Expense
      const { data: expData, error: expError } = await supabase
        .from('expenses')
        .select('*')
        .eq('id', expenseId!)
        .single()

      if (expError) {
        console.error('Expense fetch error:', expError)
        navigate('/groups')
        return
      }

      const exp = expData as ExpenseInfo
      setExpense(exp)

      // 2. Fetch Group Name
      const { data: grpData } = await supabase
        .from('groups')
        .select('name')
        .eq('id', exp.group_id)
        .single()
      
      if (grpData) setGroupName(grpData.name)

      // 3. Fetch Splits & user profile details
      const { data: splitRows, error: splitsError } = await supabase
        .from('expense_splits')
        .select('*, profiles(*)')
        .eq('expense_id', expenseId!)

      if (splitsError) throw splitsError

      const splitList: SplitItem[] = (splitRows || []).map((s: any) => ({
        id: s.id,
        user_id: s.user_id,
        amount: Number(s.amount),
        name: s.profiles?.name || 'Unknown User',
        public_id: s.profiles?.public_id || '------',
        avatar_url: s.profiles?.avatar_url || null
      }))
      setSplits(splitList)

      // 4. Fetch Payer Name
      const { data: payerProfile } = await supabase
        .from('profiles')
        .select('name')
        .eq('id', exp.paid_by)
        .single()
      
      if (payerProfile) setPayerName(payerProfile.name)

    } catch (err: any) {
      console.error('Error fetching expense details:', err)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-6 bg-white/5 rounded-xl w-24 mb-2" />
        <div className="h-8 bg-white/5 rounded-xl w-1/3 mb-6" />
        <div className="glass-card p-6 h-[300px] shimmer" />
      </div>
    )
  }

  if (!expense) {
    return (
      <div className="space-y-4 text-center py-12">
        <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
        <p className="text-sm text-slate-300">Expense details not found.</p>
        <button
          onClick={() => navigate('/groups')}
          className="text-xs text-slate-400 hover:text-white underline"
        >
          Back to Pools
        </button>
      </div>
    )
  }

  const isReceiptImage = expense.receipt_url && 
    (expense.receipt_url.toLowerCase().endsWith('.png') || 
     expense.receipt_url.toLowerCase().endsWith('.jpg') || 
     expense.receipt_url.toLowerCase().endsWith('.jpeg') ||
     expense.receipt_url.includes('image'));

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div>
        <button
          onClick={() => navigate(`/group/${expense.group_id}`)}
          className="text-xs text-slate-400 hover:text-white transition-colors flex items-center gap-1.5 mb-3 cursor-pointer bg-transparent border-none p-0"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Group Pod
        </button>
        
        <h1 className="text-2xl font-bold tracking-tight text-white line-clamp-1">
          {expense.title}
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Group Cluster: <span className="text-slate-200">{groupName}</span>
        </p>
      </div>

      {/* Main Grid: Details Card vs. Receipt Card */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Splits and metadata */}
        <div className="glass-card p-6 space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-white/5">
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                Gross Financial Amount
              </p>
              <p className="text-3xl font-bold text-white mt-1">
                ${expense.amount.toFixed(2)}
              </p>
            </div>
            
            <div className="text-right">
              <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                Paid By
              </p>
              <p className="text-sm font-semibold text-violet-400 mt-1 flex items-center gap-1.5 justify-end">
                <User className="w-4 h-4" /> {payerName}
              </p>
            </div>
          </div>

          {/* Splits Breakdown list */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Splits Allocation Breakdown
            </h3>
            
            <div className="space-y-3">
              {splits.map((split) => (
                <div key={split.id} className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <img
                      className="w-7 h-7 rounded-full border border-white/10"
                      src={
                        split.avatar_url ||
                        `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(
                          split.name
                        )}`
                      }
                      alt={split.name}
                    />
                    <div className="min-w-0">
                      <span className="text-xs text-white font-semibold block truncate">
                        {split.name}
                      </span>
                      <span className="text-[9px] text-slate-500 font-mono">
                        ID: {split.public_id}
                      </span>
                    </div>
                  </div>
                  
                  <span className="text-xs font-bold font-mono text-white">
                    ${split.amount.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Notes */}
          {expense.notes && (
            <div className="border-t border-white/5 pt-4 space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Contextual Metadata Notes
              </h4>
              <p className="text-xs text-slate-300 bg-white/[0.01] border border-white/[0.04] p-3 rounded-xl leading-relaxed">
                {expense.notes}
              </p>
            </div>
          )}

          {/* Date stamp */}
          <div className="flex items-center gap-2 border-t border-white/5 pt-4 text-xs text-slate-500">
            <Calendar className="w-4 h-4" />
            <span>
              Committed on {new Date(expense.created_at).toLocaleString(undefined, {
                dateStyle: 'medium',
                timeStyle: 'short'
              })}
            </span>
          </div>
        </div>

        {/* Receipt display container */}
        <div className="glass-card p-6 flex flex-col justify-between min-h-[300px]">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4 flex items-center gap-1.5">
              <Receipt className="w-4 h-4 text-violet-400" />
              Cryptographic Receipt Verification
            </h3>

            {expense.receipt_url ? (
              <div className="space-y-4">
                {isReceiptImage ? (
                  <div className="rounded-xl overflow-hidden border border-white/10 max-h-[320px] bg-slate-950 flex items-center justify-center">
                    <img
                      className="w-full h-full object-contain max-h-[320px]"
                      src={expense.receipt_url}
                      alt="Uploaded Invoice Receipt"
                    />
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-12 bg-white/[0.01] border border-dashed border-white/10 rounded-2xl">
                    <FileText className="w-12 h-12 text-violet-400 mb-3" />
                    <p className="text-xs text-white font-semibold mb-1">PDF Receipt Document</p>
                    <p className="text-[10px] text-slate-500">Invoice uploaded in raw PDF matrix</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-20 text-center bg-white/[0.01] border border-dashed border-white/5 rounded-2xl">
                <Receipt className="w-8 h-8 text-slate-500 mb-3" />
                <p className="text-xs text-slate-400 font-semibold mb-0.5">No receipt uploaded</p>
                <p className="text-[10px] text-slate-500">This transaction was logged without supporting invoice media.</p>
              </div>
            )}
          </div>

          {expense.receipt_url && (
            <div className="pt-4 border-t border-white/5 mt-4 flex gap-2">
              <a
                href={expense.receipt_url}
                target="_blank"
                rel="noreferrer"
                className="flex-1 bg-white hover:bg-slate-100 text-slate-900 text-xs font-semibold py-2.5 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-white/5"
              >
                <ExternalLink className="w-3.5 h-3.5" /> View Fullscreen
              </a>
            </div>
          )}
        </div>

      </div>
    </div>
  )
}
