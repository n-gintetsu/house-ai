-- =====================================================================
-- F-2-7 段階4c-1：候補選択 RPC の件数を house_record_transactions から数える
-- 適用：2026-12-18 18:46 JST（house-ai bbkjnetmdfdrzcedmbdn・SQL Editor・postgres）
-- 変更点：transaction_count 列の値を h.transaction_count（jsonb 側の legacy 列）から
--         house_record_transactions の件数（count(*)::integer）に変更。それ以外は変更なし
-- 維持：引数・戻り値の形・SECURITY INVOKER・STABLE・search_path ''・実行権限（authenticated / service_role のみ）
-- 検証（同一トランザクション内・すべて合格）：
--   R1 新旧 RPC の候補ID・並び順・件数が一致（U＝組織E Owner、W＝組織F Owner でなりすまし）
--   R2 U の候補に組織E のカルテが出て、件数が実数と一致、全候補が組織E
--   R3 W は組織E のカルテに一致する住所でも候補0件
--   V1〜V6 SECURITY INVOKER／search_path／実行権限／戻り値の形／新テーブル使用／生存カルテの件数一致
-- 適用後の読み取り：新テーブル使用 true・旧列参照なし・acl 変更なし
-- 巻き戻し：h.transaction_count を返す元の定義（migrations/2026-09-28-house-records-candidate-rpc.sql）で CREATE OR REPLACE
-- この記録は本番適用済みの SQL。再実行しないこと
-- =====================================================================
create or replace function public.find_house_record_candidates(p_address text)
returns table(id uuid, address_raw text, property_type text, building_name text,
              unit_no text, transaction_count integer, last_completed_at timestamp with time zone)
language plpgsql
stable
set search_path to ''
as $function$
#variable_conflict use_column
declare
  k text;
begin
  k := public.normalize_property_address_v1(p_address);
  if k is null then return; end if;
  return query
    select h.id, h.address_raw, h.property_type, h.building_name,
           h.unit_no,
           (select count(*)::integer
              from public.house_record_transactions t
             where t.house_record_id = h.id),
           h.last_completed_at
      from public.house_records h
     where h.org_id = public.current_org_id()
       and h.deleted_at is null
       and h.match_key = k
     order by h.last_completed_at desc nulls last, h.id
     limit 20;
end
$function$;
