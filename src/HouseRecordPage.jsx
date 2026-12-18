import { useState, useEffect, useRef } from 'react'
import { ChevronLeft, X, Loader, Plus } from 'lucide-react'
import { supabase } from './supabaseClient'
import WorkspaceNav from './WorkspaceNav'
import MobileHeader from './MobileHeader'
import { checkWorkspaceCreateGate, TrialStartModal, ContractRequiredModal } from './BillingGate'
import { CONTRACT_TYPES, PROPERTY_TYPES, propertyFieldsFor } from './workspaceConstants'

const glass = {
  background: 'rgba(15,23,42,0.85)',
  border: '1px solid rgba(255,255,255,0.08)',
  boxShadow: '0 0 30px rgba(201,168,76,0.15)',
}

const ROADMAP_TEMPLATES = {
  '賃貸':     ['問い合わせ', '内見', '申込', '保証会社審査', '契約', '入金', '鍵渡し', '完了'],
  '売買':     ['問い合わせ', '内見', '購入申込', 'ローン事前審査', 'ローン本審査', '契約', '決済', '登記', '引渡し', '完了'],
  'リフォーム': ['現地調査', '見積', '契約', '着工', '中間確認', '完工', '引渡し', '完了'],
}
const ROADMAP_DEFAULT = ['問い合わせ', '契約', '完了']

function getRoadmapLabels(contractType) {
  return ROADMAP_TEMPLATES[contractType] || ROADMAP_DEFAULT
}

function formatDate(iso) {
  if (!iso) return '-'
  const d = new Date(iso)
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`
}

function formatEventDate(dateStr) {
  if (!dateStr) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const parts = dateStr.split('-')
    return `${parseInt(parts[1])}/${parseInt(parts[2])}`
  }
  const d = new Date(dateStr)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

// ===================== プリフィル新規作成モーダル =====================
// house_records の snapshot から住所・契約種別・関係者を引き継いで新規案件を作成する
function PrefillCreateModal({ house, onClose }) {
  const snap = house.snapshot || {}
  const property = snap.property || {}
  // 引き継ぐ関係者（snapshot.members）
  const inheritedMembers = snap.members || []

  const [form, setForm] = useState({
    title: property.property_name || house.property_name || '',
    property_address: property.address_raw || house.address_raw || '',
    customer_name: '',      // 顧客名は引き継がない（新しい取引なので空）
    agent_name: '',
    contract_type: property.contract_type || house.contract_type || '売買',
    // 物件の属性は家カルテの列から引き継ぐ（snapshot には入っていない）
    property_type: house.property_type || '',
    building_name: house.building_name || '',
    unit_no: house.unit_no || '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [createdWsId, setCreatedWsId] = useState(null)
  const [partialFailures, setPartialFailures] = useState([])
  const [ownerFailed, setOwnerFailed] = useState(false)
  const inFlightRef = useRef(false)

  const handleChange = (key, value) => setForm(prev => ({ ...prev, [key]: value }))

  const handleSubmit = async () => {
    if (inFlightRef.current) return
    inFlightRef.current = true
    try { await doSubmit() } finally { inFlightRef.current = false }
  }

  const doSubmit = async () => {
    if (!form.title || !form.customer_name || !form.contract_type) {
      setError('案件名・お客様名・契約種別は必須です'); return
    }
    // 家カルテから作る案件は必ず物件に紐づくため、物件種別は必須
    if (!form.property_type) { setError('物件種別を選択してください'); return }
    setSubmitting(true); setError('')
    try {
      // 0) 本人確認（user_id / email は必ず getUser の結果から取る）
      const { data: userData, error: userErr } = await supabase.auth.getUser()
      if (userErr || !userData || !userData.user) {
        setError('ログインの有効期限が切れています。ログアウトして入り直してください。')
        setSubmitting(false); return
      }

      // 0-2) org を持たないユーザーは、案件作成の前に自分専用の org を発行
      // （workspaces の INSERT RLS が current_org_id() IS NOT NULL を要求するため）
      const { error: ensureOrgError } = await supabase.rpc('ensure_org_for_current_user')
      if (ensureOrgError) {
        setError('組織の準備に失敗しました。' + (ensureOrgError.message || ''))
        setSubmitting(false); return
      }

      // 1) ws_code 採番 + workspaces insert
      // ★★.select() / .single() を付けない（RETURNING を使わない）。★★
      //   workspaces の SELECT ポリシーは USING can_access_workspace(id) で、この関数は
      //   ws_id をキーに workspaces 自身と workspace_members を引き直す実装。
      //   INSERT ... RETURNING の最中は、挿入中の行が同一コマンド内の関数から不可視のため、
      //   org_id が正しくても必ず RLS 違反になる。
      //   通常の新規作成（WorkspacePage.jsx の CreateModal）が成功しているのは
      //   RETURNING を使っていないため。ここも同じ形に揃える。
      //
      // ★id はクライアントで先に決める。戻り値に頼らなくなるので RETURNING が不要になる。
      const newId = crypto.randomUUID()
      // ★ws_code は next_workspace_code() に採番させる。件数から組み立てない
      //   （count 方式は他org の行が見えない前提に依存し、同時実行でも重複する）。
      const codeRes = await supabase.rpc('next_workspace_code')
      if (codeRes.error) { setError('案件番号の採番に失敗しました。' + (codeRes.error.message || '')); setSubmitting(false); return }
      const wsCode = codeRes.data
      // 出し分けで隠れている項目は null にする。空文字も null に寄せる。
      const pFields = propertyFieldsFor(form.property_type)
      const trimOrNull = (v) => {
        const t = String(v || '').trim()
        return t === '' ? null : t
      }
      // ★house_record_id はここで設定しない。
      //   設定すると昇格時に「上書き保存」の経路へ入り、取引履歴に追加されなくなる。
      //   この案件をどの家カルテへ紐づけるかは完了時に判定する（F-2-7 で扱う）。
      const { error: wsErr } = await supabase.from('workspaces').insert({
        id: newId,
        ws_code: wsCode,
        title: form.title,
        customer_name: form.customer_name,
        agent_name: form.agent_name,
        contract_type: form.contract_type,
        // 家カルテから作る案件は必ず物件に紐づく
        property_scope: 'property',
        property_type: trimOrNull(form.property_type),
        property_address: form.property_address,
        building_name: pFields.building ? trimOrNull(form.building_name) : null,
        unit_no: pFields.unit ? trimOrNull(form.unit_no) : null,
        status: '進行中',
        progress: 0,
      })
      if (wsErr) throw wsErr

      // 1-2) 作成者を Owner として登録する（これが無いと作成者自身がメンバーにならない）
      //      失敗したら以降は何もしない
      const { error: ownerErr } = await supabase.from('workspace_members').insert({
        workspace_id: newId,
        user_id: userData.user.id,
        email: userData.user.email || '',
        role: 'Owner',
        status: 'active',
        invited_by: userData.user.id,
      })
      if (ownerErr) {
        setOwnerFailed(true)
        setSubmitting(false)
        return
      }

      // 以下は互いに依存しないので、1つが失敗しても残りは実行する
      const failed = []

      // 2) 資料欄の固定フォルダ2行（CreateModal と同じ値）
      const { error: foldersErr } = await supabase.from('ws_file_folders').insert([
        { workspace_id: newId, role_label: '自社（不動産）', is_fixed: true, sort_order: 0 },
        { workspace_id: newId, role_label: '顧客', is_fixed: true, sort_order: 1 },
      ])
      if (foldersErr) failed.push('資料フォルダ')

      // 3) 契約種別に応じたロードマップ雛形を roadmap_steps に一括 insert（新規・全未着手）
      const labels = getRoadmapLabels(form.contract_type)
      const { error: stepsErr } = await supabase.from('roadmap_steps').insert(
        labels.map((label, i) => ({
          workspace_id: newId, step_order: i + 1, label, state: i === 0 ? '進行中' : '未着手'
        }))
      )
      if (stepsErr) failed.push('工程表')

      // 4) 前回の関係者を ws_members に引き継ぎ insert
      if (inheritedMembers.length > 0) {
        const { error: membersErr } = await supabase.from('ws_members').insert(
          inheritedMembers.map(m => ({
            workspace_id: newId,
            name: m.name,
            role_label: m.role_label,
            permission: m.permission,
          }))
        )
        if (membersErr) failed.push('関係者の引き継ぎ')
      }

      // 一部でも失敗したら自動では遷移せず、モーダルに失敗内容と「案件を開く」を出す
      if (failed.length > 0) {
        setCreatedWsId(newId)
        setPartialFailures(failed)
        setSubmitting(false)
        return
      }

      // 5) 新しい案件ダッシュボードへ遷移
      window.location.href = `/workspace?id=${newId}`
    } catch (e) {
      console.error('PrefillCreate error', e)
      setError('作成に失敗しました: ' + (e.message || ''))
      setSubmitting(false)
    }
  }

  const inputStyle = {
    fontSize: 16, fontWeight: 400,
    background: 'rgba(255,255,255,0.06)',
    border: '1px solid rgba(255,255,255,0.12)',
    color: '#E2E8F0', padding: '10px 14px', borderRadius: 8,
    width: '100%', boxSizing: 'border-box', outline: 'none', fontFamily: 'inherit',
  }
  const labelStyle = { fontSize: 11, color: '#94A3B8', marginBottom: 6, fontWeight: 400 }
  const showFields = propertyFieldsFor(form.property_type)

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ background: 'rgba(10,15,30,0.98)', border: '1px solid rgba(201,168,76,0.4)', borderRadius: 16, padding: 28, width: '100%', maxWidth: 500, maxHeight: 'calc(100vh - 40px)', overflowY: 'auto', boxShadow: '0 0 40px rgba(201,168,76,0.2)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 500, color: '#E2E8F0', marginBottom: 4 }}>この家で新規案件を作成</div>
            <div style={{ fontSize: 11, color: '#64748B', fontWeight: 400 }}>住所・契約種別・関係者を前回から引き継ぎます</div>
          </div>
          <button onClick={onClose} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 4 }}>
            <X size={18} color="#64748B" />
          </button>
        </div>

        {ownerFailed ? (
          <div>
            <div style={{ fontSize: 13, color: '#E2E8F0', fontWeight: 400, lineHeight: 1.7, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, padding: '16px 18px', marginBottom: 20 }}>
              案件は作成されましたが、メンバー登録に失敗したため処理を中断しました。同じ内容で作成し直さず、時間をおいて案件一覧を確認してください。
            </div>
            <button onClick={onClose} style={{ width: '100%', background: '#c9a84c', color: '#0A0F1E', border: 'none', borderRadius: 8, padding: '11px', fontSize: 14, fontWeight: 500, cursor: 'pointer' }}>閉じる</button>
          </div>
        ) : partialFailures.length > 0 ? (
          <div>
            <div style={{ fontSize: 13, color: '#E2E8F0', fontWeight: 400, lineHeight: 1.7, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, padding: '16px 18px', marginBottom: 20 }}>
              案件は作成されましたが、次の作成に失敗しました：{partialFailures.join('・')}。案件を開いて内容を確認してください。
            </div>
            <button onClick={() => { window.location.href = `/workspace?id=${createdWsId}` }} style={{ width: '100%', background: '#c9a84c', color: '#0A0F1E', border: 'none', borderRadius: 8, padding: '11px', fontSize: 14, fontWeight: 500, cursor: 'pointer' }}>案件を開く</button>
          </div>
        ) : (
        <div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div style={{ fontSize: 11, color: '#94A3B8', marginBottom: 6, fontWeight: 400 }}>案件名 *</div>
            <input type="text" value={form.title} onChange={e => handleChange('title', e.target.value)} placeholder="案件名を入力" style={inputStyle} />
          </div>
          <div>
            <div style={labelStyle}>物件種別 *</div>
            <select value={form.property_type} onChange={e => handleChange('property_type', e.target.value)} style={{ ...inputStyle, appearance: 'none', WebkitAppearance: 'none' }}>
              <option value="" style={{ background: '#0F172A' }}>選択してください</option>
              {PROPERTY_TYPES.map(pt => <option key={pt.value} value={pt.value} style={{ background: '#0F172A' }}>{pt.label}</option>)}
            </select>
          </div>
          <div>
            <div style={{ fontSize: 11, color: '#94A3B8', marginBottom: 6, fontWeight: 400 }}>物件住所</div>
            <input type="text" value={form.property_address} onChange={e => handleChange('property_address', e.target.value)} style={inputStyle} />
          </div>
          {showFields.building ? (
            <div>
              <div style={labelStyle}>建物名</div>
              <input type="text" value={form.building_name} onChange={e => handleChange('building_name', e.target.value)} placeholder="例：〇〇マンション" style={inputStyle} />
            </div>
          ) : null}
          {showFields.unit ? (
            <div>
              <div style={labelStyle}>部屋番号</div>
              <input type="text" value={form.unit_no} onChange={e => handleChange('unit_no', e.target.value)} placeholder="例：201" style={inputStyle} />
            </div>
          ) : null}
          <div>
            <div style={{ fontSize: 11, color: '#94A3B8', marginBottom: 6, fontWeight: 400 }}>お客様名 * <span style={{ color: '#475569', fontSize: 10 }}>（新しい取引のため空欄）</span></div>
            <input type="text" value={form.customer_name} onChange={e => handleChange('customer_name', e.target.value)} placeholder="お客様名を入力" style={inputStyle} />
          </div>
          <div>
            <div style={{ fontSize: 11, color: '#94A3B8', marginBottom: 6, fontWeight: 400 }}>担当</div>
            <input type="text" value={form.agent_name} onChange={e => handleChange('agent_name', e.target.value)} placeholder="担当者名" style={inputStyle} />
          </div>
          <div>
            <div style={{ fontSize: 11, color: '#94A3B8', marginBottom: 6, fontWeight: 400 }}>契約種別 *</div>
            <select value={form.contract_type} onChange={e => handleChange('contract_type', e.target.value)} style={{ ...inputStyle, appearance: 'none', WebkitAppearance: 'none' }}>
              {CONTRACT_TYPES.map(t => <option key={t} value={t} style={{ background: '#0F172A' }}>{t}</option>)}
            </select>
          </div>
          {inheritedMembers.length > 0 ? (
            <div style={{ background: 'rgba(201,168,76,0.06)', border: '1px solid rgba(201,168,76,0.2)', borderRadius: 8, padding: '10px 14px' }}>
              <div style={{ fontSize: 11, color: '#c9a84c', fontWeight: 500, marginBottom: 8 }}>引き継ぐ関係者（{inheritedMembers.length}名）</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {inheritedMembers.map((m, i) => (
                  <span key={i} style={{ fontSize: 11, color: '#CBD5E1', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 4, padding: '2px 8px', fontWeight: 400 }}>
                    {m.name} / {m.role_label}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {error ? <div style={{ marginTop: 12, fontSize: 12, color: '#F87171', fontWeight: 400 }}>{error}</div> : null}

        <div style={{ display: 'flex', gap: 10, marginTop: 24 }}>
          <button onClick={onClose} style={{ flex: 1, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: '#94A3B8', borderRadius: 8, padding: '10px', fontSize: 14, fontWeight: 400, cursor: 'pointer' }}>
            キャンセル
          </button>
          <button
            onClick={handleSubmit}
            disabled={submitting}
            style={{ flex: 1, background: submitting ? 'rgba(201,168,76,0.5)' : '#c9a84c', color: '#0A0F1E', border: 'none', borderRadius: 8, padding: '10px', fontSize: 14, fontWeight: 500, cursor: submitting ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
          >
            {submitting ? <Loader size={14} /> : null}
            作成して開く
          </button>
        </div>
        </div>
        )}
      </div>
    </div>
  )
}

// ===================== 家カルテ詳細ページ =====================

export default function HouseRecordPage() {
  const houseId = window.location.pathname.split('/')[2]
  const [record, setRecord] = useState(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [showPrefillModal, setShowPrefillModal] = useState(false)
  const [gateChecking, setGateChecking] = useState(false)
  const [gateModal, setGateModal] = useState('')   // '' | 'trial' | 'contract'
  // 取引履歴の明細（正本は house_record_transactions）。null=読み込み中
  const [txRows, setTxRows] = useState(null)
  const [txError, setTxError] = useState(false)

  // 契約可否の判定は BillingGate に集約する。ここでは結果の state だけを見る。
  const handleCreateClick = async () => {
    if (gateChecking) return
    setGateChecking(true)
    const g = await checkWorkspaceCreateGate()
    setGateChecking(false)
    if (g.state === 'allow') { setShowPrefillModal(true); return }
    if (g.state === 'trial') { setGateModal('trial'); return }
    if (g.state === 'contract') { setGateModal('contract'); return }
    window.alert(g.message || '契約状態を確認できませんでした。')
  }
  const [isNarrow, setIsNarrow] = useState(typeof window !== 'undefined' ? window.innerWidth < 768 : false)

  useEffect(() => {
    const onResize = () => setIsNarrow(window.innerWidth < 768)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    // 別の家カルテに切り替わった後に、前の家カルテの読み込み結果で上書きしない
    let cancelled = false
    // 別の家カルテに切り替わったときに前の取引履歴を出さないよう、読み込み中に戻す
    setTxRows(null)
    setTxError(false)
    if (!houseId) { setNotFound(true); setLoading(false); return }
    supabase.from('house_records').select('*').eq('id', houseId).is('deleted_at', null).single()
      .then(({ data, error }) => {
        if (cancelled) return
        if (error || !data) { setNotFound(true) } else { setRecord(data) }
        setLoading(false)
        if (error || !data) return
        // 家カルテが取れたときだけ取引履歴を読む。失敗しても旧 jsonb には切り替えない
        supabase.from('house_record_transactions')
          .select('id, workspace_id, ws_code, contract_type, customer_name, agent_name, completed_at, promoted_at, created_at')
          .eq('house_record_id', houseId)
          .order('promoted_at', { ascending: true })
          .order('created_at', { ascending: true })
          .order('id', { ascending: true })
          .then(({ data: txData, error: txErr }) => {
            if (cancelled) return
            if (txErr) { setTxError(true); return }
            setTxRows(txData || [])
          })
      })
    return () => { cancelled = true }
  }, [houseId])

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #0A0F1E 0%, #0F172A 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#E2E8F0', fontFamily: "'Noto Sans JP', sans-serif" }}>
        <span style={{ fontSize: 14, color: '#64748B', fontWeight: 400 }}>読み込み中...</span>
      </div>
    )
  }

  if (notFound || !record) {
    return (
      <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #0A0F1E 0%, #0F172A 100%)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, color: '#E2E8F0', fontFamily: "'Noto Sans JP', sans-serif" }}>
        <div style={{ fontSize: 15, color: '#94A3B8', fontWeight: 400 }}>家カルテが見つかりません。</div>
        <button onClick={() => { window.location.href = '/houses' }} style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: '#E2E8F0', borderRadius: 8, padding: '8px 16px', fontSize: 13, fontWeight: 400, cursor: 'pointer' }}>
          <ChevronLeft size={14} />一覧に戻る
        </button>
      </div>
    )
  }

  const snap = record.snapshot || {}
  const property = snap.property || {}
  const roadmap = snap.roadmap || []
  const timeline = snap.timeline || []
  const members = snap.members || []
  // 件数は明細の行数から出す。読み込み中・失敗のときは「-」
  const txLoaded = !txError && Array.isArray(txRows)
  const txCountLabel = txLoaded ? txRows.length + '回' : '-'
  // 物件種別は英字スラッグで保存されているので表示名に直す。未設定なら「未入力」
  const propertyTypeDef = PROPERTY_TYPES.filter(pt => pt.value === record.property_type)[0]
  const propertyTypeLabel = propertyTypeDef ? propertyTypeDef.label : (record.property_type || '')

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #0A0F1E 0%, #0F172A 100%)', color: '#E2E8F0', fontFamily: "'Noto Sans JP', sans-serif" }}>

      {/* ヘッダー（疑似ガラス。backdrop-filterは使わない） */}
      {isNarrow ? (
        <MobileHeader
          current="/houses"
          pageTitle={property.property_name || record.address_key || '家カルテ'}
          actions={(
            <button onClick={() => { window.history.back() }} style={{ background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', padding: '4px 6px', flexShrink: 0 }}>
              <ChevronLeft size={14} color="#64748B" />
            </button>
          )}
        />
      ) : (
        <header style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100, height: 64, background: 'rgba(10,15,30,0.95)', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', gap: 12, padding: '0 24px', boxSizing: 'border-box', overflowX: 'auto' }}>
          <img src="/logo.png" alt="HOUSE-AI" style={{ height: 34, objectFit: 'contain', flexShrink: 0, filter: 'drop-shadow(0 0 8px rgba(201,168,76,0.6))' }} />
          <div style={{ width: 1, height: 20, background: 'rgba(255,255,255,0.15)', flexShrink: 0 }} />
          <button onClick={() => { window.history.back() }} style={{ background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', padding: '4px 6px', flexShrink: 0 }}>
            <ChevronLeft size={14} color="#64748B" />
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 500, color: '#E2E8F0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {property.property_name || record.address_key || '家カルテ'}
            </div>
            <div style={{ fontSize: 10, color: '#c9a84c', fontWeight: 400, letterSpacing: 1 }}>HOUSE RECORD</div>
          </div>
          <WorkspaceNav current="/houses" />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <div style={{ background: 'rgba(201,168,76,0.12)', border: '1px solid rgba(201,168,76,0.35)', borderRadius: 20, padding: '3px 12px' }}>
              <span style={{ fontSize: 11, color: '#c9a84c', fontWeight: 500 }}>取引{txCountLabel}</span>
            </div>
            {/* プリフィル新規案件作成ボタン */}
            <button
              onClick={handleCreateClick}
              disabled={gateChecking}
              style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#c9a84c', color: '#0A0F1E', border: 'none', borderRadius: 7, padding: '5px 12px', fontSize: 12, fontWeight: 500, cursor: 'pointer' }}
            >
              <Plus size={13} />
              この家で新規案件を作成
            </button>
          </div>
        </header>
      )}

      <main style={{ paddingTop: isNarrow ? 110 : 80, paddingBottom: 60, paddingLeft: 24, paddingRight: 24, maxWidth: 1000, margin: '0 auto', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 20 }}>

        {/* 物件基本情報 */}
        <div style={{ ...glass, borderRadius: 14, padding: 24 }}>
          <div style={{ fontSize: 10, color: '#c9a84c', fontWeight: 500, letterSpacing: 3, marginBottom: 10 }}>PROPERTY</div>
          <div style={{ fontSize: 18, fontWeight: 500, color: '#E2E8F0', marginBottom: 4 }}>
            {property.property_name || record.property_name || '-'}
          </div>
          <div style={{ fontSize: 13, color: '#94A3B8', fontWeight: 400, marginBottom: (record.building_name || record.unit_no) ? 4 : 18 }}>
            {property.address_raw || record.address_raw || record.address_key || '-'}
          </div>
          {(record.building_name || record.unit_no) ? (
            <div style={{ fontSize: 13, color: '#94A3B8', fontWeight: 400, marginBottom: 18, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              {record.building_name ? <span>{record.building_name}</span> : null}
              {record.unit_no ? <span>{record.unit_no}</span> : null}
            </div>
          ) : null}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {[
              { label: '物件種別', value: propertyTypeLabel },
              { label: '契約種別', value: property.contract_type || record.contract_type },
              { label: '取引回数', value: txCountLabel, gold: true },
              { label: '初回完了', value: formatDate(record.first_completed_at) },
              { label: '最終完了', value: formatDate(record.last_completed_at) },
              { label: '最終更新', value: formatDate(record.updated_at) },
            ].map(item => (
              <div key={item.label} style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.09)', borderRadius: 8, padding: '10px 16px', textAlign: 'center' }}>
                <div style={{ fontSize: 9, color: '#64748B', fontWeight: 400, marginBottom: 4 }}>{item.label}</div>
                <div style={{ fontSize: 14, color: item.value ? (item.gold ? '#c9a84c' : '#E2E8F0') : '#475569', fontWeight: 500 }}>{item.value ? item.value : (item.label === '物件種別' ? '未入力' : '-')}</div>
              </div>
            ))}
          </div>
        </div>

        {/* ロードマップ最終状態 */}
        {roadmap.length > 0 ? (
          <div style={{ ...glass, borderRadius: 14, padding: 24 }}>
            <div style={{ fontSize: 10, color: '#c9a84c', fontWeight: 500, letterSpacing: 3, marginBottom: 16 }}>ROADMAP（最終状態）</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {roadmap.map((s, idx) => (
                <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 6, background: s.state === '完了' ? 'rgba(201,168,76,0.12)' : 'rgba(255,255,255,0.04)', border: s.state === '完了' ? '1px solid rgba(201,168,76,0.4)' : '1px solid rgba(255,255,255,0.08)', borderRadius: 20, padding: '4px 12px' }}>
                  <div style={{ width: 6, height: 6, borderRadius: '50%', background: s.state === '完了' ? '#c9a84c' : s.state === '進行中' ? '#60A5FA' : '#475569', flexShrink: 0 }} />
                  <span style={{ fontSize: 12, color: s.state === '完了' ? '#c9a84c' : '#94A3B8', fontWeight: s.state === '完了' ? 500 : 400 }}>{s.label}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* タイムライン */}
        {timeline.length > 0 ? (
          <div style={{ ...glass, borderRadius: 14, padding: 24 }}>
            <div style={{ fontSize: 10, color: '#c9a84c', fontWeight: 500, letterSpacing: 3, marginBottom: 16 }}>TIMELINE</div>
            {timeline.map((item, idx) => (
              <div key={idx} style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#c9a84c', marginTop: 4 }} />
                  {idx < timeline.length - 1 ? <div style={{ width: 1, height: 28, background: 'rgba(201,168,76,0.25)', marginTop: 4 }} /> : null}
                </div>
                <div style={{ paddingBottom: idx < timeline.length - 1 ? 6 : 0 }}>
                  <span style={{ fontSize: 12, color: '#c9a84c', fontWeight: 500, marginRight: 10 }}>{formatEventDate(item.event_date)}</span>
                  <span style={{ fontSize: 13, color: '#94A3B8', fontWeight: 400 }}>{item.label || ''}</span>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {/* 関係者 */}
        {members.length > 0 ? (
          <div style={{ ...glass, borderRadius: 14, padding: 24 }}>
            <div style={{ fontSize: 10, color: '#c9a84c', fontWeight: 500, letterSpacing: 3, marginBottom: 16 }}>MEMBERS</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {members.map((m, idx) => (
                <div key={idx} style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.09)', borderRadius: 8, padding: '10px 14px' }}>
                  <div style={{ fontSize: 13, color: '#E2E8F0', fontWeight: 500 }}>{m.name || ''}</div>
                  <div style={{ fontSize: 10, color: '#64748B', fontWeight: 400, marginTop: 2 }}>{m.role_label || ''} / {m.permission || ''}</div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* 取引履歴 */}
        <div style={{ ...glass, borderRadius: 14, padding: 24 }}>
          <div style={{ fontSize: 10, color: '#c9a84c', fontWeight: 500, letterSpacing: 3, marginBottom: 8 }}>TRANSACTIONS</div>
          <div style={{ fontSize: 14, color: '#E2E8F0', fontWeight: 500, marginBottom: 16 }}>取引履歴</div>
          {txError ? (
            <div style={{ fontSize: 12, color: '#475569', fontWeight: 400 }}>取引履歴を読み込めませんでした。画面を再読み込みしてください。</div>
          ) : !txLoaded ? (
            <div style={{ fontSize: 12, color: '#475569', fontWeight: 400 }}>読み込み中…</div>
          ) : txRows.length === 0 ? (
            <div style={{ fontSize: 12, color: '#475569', fontWeight: 400 }}>取引履歴がありません。</div>
          ) : (
            txRows.map((tx, idx) => (
              <div key={tx.id} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '12px 0', borderBottom: idx < txRows.length - 1 ? '1px solid rgba(255,255,255,0.06)' : 'none' }}>
                <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'rgba(201,168,76,0.15)', border: '1px solid rgba(201,168,76,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <span style={{ fontSize: 11, color: '#c9a84c', fontWeight: 500 }}>{idx + 1}</span>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 2 }}>
                    <span style={{ fontSize: 12, color: '#c9a84c', fontWeight: 500 }}>{tx.ws_code || ''}</span>
                    <span style={{ fontSize: 12, color: '#CBD5E1', fontWeight: 400 }}>{tx.contract_type || ''}</span>
                    <span style={{ fontSize: 12, color: '#94A3B8', fontWeight: 400 }}>{tx.customer_name || ''}</span>
                    <span style={{ fontSize: 12, color: '#64748B', fontWeight: 400 }}>{tx.agent_name || ''}</span>
                  </div>
                  <div style={{ fontSize: 10, color: '#475569', fontWeight: 400 }}>
                    完了: {formatDate(tx.completed_at)} / 昇格: {formatDate(tx.promoted_at)}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

      </main>

      {/* プリフィル作成モーダル */}
      {showPrefillModal ? (
        <PrefillCreateModal house={record} onClose={() => setShowPrefillModal(false)} />
      ) : null}
      {gateModal === 'trial' ? (
        <TrialStartModal
          onAllowed={() => { setGateModal(''); setShowPrefillModal(true) }}
          onContract={() => setGateModal('contract')}
          onClose={() => setGateModal('')}
        />
      ) : null}
      {gateModal === 'contract' ? (
        <ContractRequiredModal onClose={() => setGateModal('')} />
      ) : null}

    </div>
  )
}
