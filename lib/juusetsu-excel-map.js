/**
 * 全宅連「重要事項説明書（土地の売買・交換用）」xlsx への転記マップ。
 * チェックボックスは独立セルの文字「□」で、入力規則が "□,☑"。該当セルに ☑ を書けばよい。
 * ここには座標データと最小限のヘルパーだけを置き、xlsx の読み書きは行わない。
 */

export const SHEET_NAMES = {
  '土地': '重要事項説明書(土地の売買・交換用)',
  '戸建': '(1)重要事項説明書(土地建物の売買・交換用)',
  'マンション': '(2)重要事項説明書(区分所有建物の売買・交換用)',
}

// 後方互換：土地のシート名
export const SHEET_NAME = SHEET_NAMES['土地']

const DEFAULT_PROPERTY_TYPE = '土地'

export const CHECK_MARK = '☑'

// 災害区域（造成宅地防災区域・土砂災害・津波）の「外・内」の言い換え。check 型の定義に aliases として持たせる。
// exact は完全一致、prefix は前方一致（例：「区域外（参考重説より）」→ 外）。「該当しない」「対象外」などは言い換えない
const HAZARD_ZONE_ALIASES = {
  exact: { '外（区域外）': '外', '内（区域内）': '内' },
  prefix: { '区域外': '外', '区域内': '内' },
}

// 3(2) 都市計画法・建築基準法以外の法令に基づく制限：①法令名の□（3つの様式で並び・列は同じ。行だけが違う）。
// row は「古都保存法」の行（1行目）からの行の差。col は□の列。1行目は 土地 222・戸建 238・マンション 229。
const OTHER_LAW_FIRST_ROW = { '土地': 222, '戸建': 238, 'マンション': 229 }
const OTHER_LAW_BOXES = [
  { name: '古都保存法', col: 'H', row: 0 },
  { name: '都市緑地法', col: 'V', row: 0 },
  { name: '生産緑地法', col: 'AJ', row: 0 },
  { name: '特定空港周辺特別措置法', col: 'AX', row: 0 },
  { name: '景観法', col: 'H', row: 1 },
  { name: '大都市地域における住宅及び住宅地の供給の促進に関する特別措置法', col: 'V', row: 1 },
  { name: '地方拠点都市地域の整備及び産業業務施設の再配置の促進に関する法律', col: 'AJ', row: 1 },
  { name: '被災市街地復興特別措置法', col: 'AX', row: 1 },
  { name: '新住宅市街地開発法', col: 'H', row: 2 },
  { name: '新都市基盤整備法', col: 'V', row: 2 },
  { name: '旧市街地改造法', col: 'AJ', row: 2 },
  { name: '首都圏の近郊整備地帯及び都市開発区域の整備に関する法律', col: 'AX', row: 2 },
  { name: '近畿圏の近郊整備区域及び都市開発区域の整備及び開発に関する法律', col: 'H', row: 3 },
  { name: '流通業務市街地整備法', col: 'V', row: 3 },
  { name: '都市再開発法', col: 'AJ', row: 3 },
  { name: '沿道整備法', col: 'AX', row: 3 },
  { name: '集落地域整備法', col: 'H', row: 4 },
  { name: '密集市街地における防災街区の整備の促進に関する法律', col: 'V', row: 4 },
  { name: '地域における歴史的風致の維持及び向上に関する法律', col: 'AJ', row: 4 },
  { name: '港湾法', col: 'AX', row: 4 },
  { name: '住宅地区改良法', col: 'H', row: 5 },
  { name: '公有地拡大推進法', col: 'V', row: 5 },
  { name: '農地法', col: 'AJ', row: 5 },
  { name: '宅地造成及び特定盛土等規制法', col: 'AX', row: 5 },
  { name: 'マンションの再生等の円滑化に関する法律', col: 'H', row: 6 },
  { name: '長期優良住宅の普及の促進に関する法律', col: 'V', row: 6 },
  { name: '都市公園法', col: 'AJ', row: 6 },
  { name: '自然公園法', col: 'AX', row: 6 },
  { name: '首都圏近郊緑地保全法', col: 'H', row: 7 },
  { name: '近畿圏の保全区域の整備に関する法律', col: 'V', row: 7 },
  { name: '都市の低炭素化の促進に関する法律', col: 'AJ', row: 7 },
  { name: '地域における生物の多様性の増進のための活動の促進等に関する法律', col: 'AX', row: 7 },
  { name: '水防法', col: 'H', row: 8 },
  { name: '下水道法', col: 'V', row: 8 },
  { name: '河川法', col: 'AJ', row: 8 },
  { name: '特定都市河川浸水被害対策法', col: 'AX', row: 8 },
  { name: '海岸法', col: 'H', row: 9 },
  { name: '津波防災地域づくりに関する法律', col: 'V', row: 9 },
  { name: '砂防法', col: 'AJ', row: 9 },
  { name: '地すべり等防止法', col: 'AX', row: 9 },
  { name: '急傾斜地法', col: 'H', row: 10 },
  { name: '森林法', col: 'V', row: 10 },
  { name: '森林経営管理法', col: 'AJ', row: 10 },
  { name: '道路法', col: 'AX', row: 10 },
  { name: '踏切道改良促進法', col: 'H', row: 11 },
  { name: '全国新幹線鉄道整備法', col: 'V', row: 11 },
  { name: '土地収用法', col: 'AJ', row: 11 },
  { name: '文化財保護法', col: 'AX', row: 11 },
  { name: '航空法', col: 'H', row: 12 },
  { name: '国土利用計画法', col: 'V', row: 12 },
  { name: '核原料物質、核燃料物質及び原子炉の規制に関する法律', col: 'AJ', row: 12 },
  { name: '廃棄物の処理及び清掃に関する法律', col: 'AX', row: 12 },
  { name: '土壌汚染対策法', col: 'H', row: 13 },
  { name: '都市再生特別措置法', col: 'V', row: 13 },
  { name: '地域再生法', col: 'AJ', row: 13 },
  { name: '高齢者、障害者等の移動等の円滑化の促進に関する法律', col: 'AX', row: 13 },
  { name: '災害対策基本法', col: 'H', row: 14 },
  { name: '東日本大震災復興特別区域法', col: 'V', row: 14 },
  { name: '大規模災害からの復興に関する法律', col: 'AJ', row: 14 },
  { name: '重要土地等調査法', col: 'AX', row: 14 },
]

// 別名 → 様式の法令名（同じ□に☑を付ける）
const OTHER_LAW_ALIASES = {
  '原子炉等規制法': '核原料物質、核燃料物質及び原子炉の規制に関する法律',
  'バリアフリー法': '高齢者、障害者等の移動等の円滑化の促進に関する法律',
  '古都における歴史的風土の保存に関する特別措置法': '古都保存法',
  '急傾斜地の崩壊による災害の防止に関する法律': '急傾斜地法',
  '公有地の拡大の推進に関する法律': '公有地拡大推進法',
  '幹線道路の沿道の整備に関する法律': '沿道整備法',
  '宅地造成等規制法': '宅地造成及び特定盛土等規制法',
  '盛土規制法': '宅地造成及び特定盛土等規制法',
  'マンションの建替え等の円滑化に関する法律': 'マンションの再生等の円滑化に関する法律',
  'マンション建替え円滑化法': 'マンションの再生等の円滑化に関する法律',
  '歴史まちづくり法': '地域における歴史的風致の維持及び向上に関する法律',
  '密集法': '密集市街地における防災街区の整備の促進に関する法律',
  '低炭素まちづくり法': '都市の低炭素化の促進に関する法律',
  'エコまち法': '都市の低炭素化の促進に関する法律',
  '長期優良住宅法': '長期優良住宅の普及の促進に関する法律',
  '廃棄物処理法': '廃棄物の処理及び清掃に関する法律',
  '廃掃法': '廃棄物の処理及び清掃に関する法律',
  '津波防災地域づくり法': '津波防災地域づくりに関する法律',
  '重要施設周辺及び国境離島等における土地等の利用状況の調査及び利用の規制等に関する法律': '重要土地等調査法',
  '大都市法': '大都市地域における住宅及び住宅地の供給の促進に関する特別措置法',
}

// designation_checks は「、」「,」「，」「・」で区切るので、これらを含む名前は cells に入れない
// （「核原料物質、…」「高齢者、…」は別名の「原子炉等規制法」「バリアフリー法」で受ける）
const DESIGNATION_SEPARATOR = /[、,，・]/

// 種別ごとの法令名の□の cells（様式の法令名と別名 → セル）を作る
function buildOtherLawCells(propertyType) {
  const first = OTHER_LAW_FIRST_ROW[propertyType]
  const cellOf = {}
  for (const box of OTHER_LAW_BOXES) cellOf[box.name] = box.col + (first + box.row)
  const cells = {}
  for (const box of OTHER_LAW_BOXES) {
    if (DESIGNATION_SEPARATOR.test(box.name)) continue
    cells[box.name] = cellOf[box.name]
  }
  for (const alias of Object.keys(OTHER_LAW_ALIASES)) {
    if (DESIGNATION_SEPARATOR.test(alias)) continue
    cells[alias] = cellOf[OTHER_LAW_ALIASES[alias]]
  }
  return cells
}

// 土地（土地の売買・交換用）。後方互換のため EXCEL_MAP の名前でもエクスポートする。
export const EXCEL_MAP = {
  property_info: {
    parcels: {
      type: 'parcels',
      rows: [41, 43, 45, 47, 49],
      cols: { address: 'F', lot_number: 'AC', land_category: 'AL', registered_area: 'AW', share: 'BE' },
      strip: { registered_area: '㎡' },
      totalCount: 'AE51',
      totalArea: 'AY51',
      extraCount: 'K51',
    },
  },
  rights: {
    owner_address: { type: 'longtext', cell: 'S84' },
    owner_name: { type: 'longtext', cell: 'S85' },
    registry_date: { type: 'reiwa_date', year: 'AB83', month: 'AF83', day: 'AJ83' },
    ownership_restrictions: { type: 'rights', has: 'H90', none: 'M90', items: { '差押登記': 'S86', '仮差押': 'S87', '仮処分': 'S88', '所有権移転仮登記': 'S89' }, other: { check: 'S90', text: 'V90' } },
    ownership_restrictions_detail: { type: 'rights_detail', cell: 'AE86', refCheck: 'AQ83' },
    other_rights: { type: 'rights', has: 'H97', none: 'M97', items: { '地上権': 'S93', '抵当権': 'S94', '根抵当権': 'S95', '賃借権': 'S96' }, other: { check: 'S97', text: 'V97' } },
    other_rights_detail: { type: 'rights_detail', cell: 'AE93', refCheck: 'AQ83' },
  },
  zoning: {
    area_division: {
      type: 'check',
      cells: {
        '市街化区域': 'U124',
        '市街化調整区域': 'AE124',
        '非線引き区域': 'U125',
        '準都市計画区域': 'U126',
        '都市計画区域外': 'U127',
      },
    },
    city_planning_restriction: {
      type: 'check',
      cells: { '有': 'Q139', '無': 'Q144' },
    },
    use_district: { type: 'text', cell: 'Q145' },
    // 用途地域から道路斜線・隣地斜線・北側斜線の有無を決めて書く（AIの読み取りは使わない）
    height_slope: { type: 'slope_by_zoning', source: 'use_district', cells: { road: 'X175', adjacent: 'AJ175', north: 'AV175' } },
    // 地域地区等：書類で指定のある言葉ごとに☑を付ける（風致地区は④の欄。地区計画は⑨、景観計画区域は(2)の景観法、立地適正化計画区域は(2)の都市再生特別措置法）
    district_designations: {
      type: 'designation_checks',
      cells: {
        '特別用途地区': 'Q147',
        '特定用途制限地域': 'Q148',
        '高層住居誘導地区': 'Q149',
        '高度地区': 'AD149',
        '高度利用地区': 'AZ149',
        '防火地域': 'Q150',
        '準防火地域': 'Y150',
        '特定防災街区整備地区': 'AH150',
        '風致地区': 'AV150',
        '地区計画': 'Z181',
        '景観計画区域': 'H223',
        '立地適正化計画区域': 'V235',
      },
    },
    // 高度地区の種類は「15m地区」の m を残すため単位は消さない。値がないときは、地域地区等に「高度地区」があるときだけ空欄として数える
    height_district_type: { type: 'height_district_text', source: 'district_designations', cell: 'AN149' },
    building_coverage: { type: 'text', cell: 'Z153', strip: '%' },
    floor_area_ratio: { type: 'text', cell: 'AA162', strip: '%' },
    // ⑦ 日影規制・絶対高さ制限、⑧ 外壁後退距離・敷地面積の最低限度、⑨ 条例・その他の制限
    // 絶対高さ制限は「有（10m）」のように括弧も値の一部なので、括弧を削らない longtext にする
    shadow_regulation: { type: 'text', cell: 'BF175' },
    absolute_height_limit: { type: 'longtext', cell: 'AW176' },
    wall_setback: { type: 'check_text', check: 'P178', cell: 'BB178' },
    min_site_area: { type: 'check_text', check: 'P179', cell: 'AF179', strip: '㎡' },
    ordinance_zones: { type: 'designation_checks', cells: { '災害危険区域': 'P181', '地区計画': 'Z181', '建築協定区域': 'AK181', '風致地区': 'AU181' } },
    // その他の区域名は1つ目を「その他」の□と欄に、2つ目以降を下の行に「☑区域名」で並べる（ordinance_detail は転記しない）
    ordinance_other: { type: 'check_list', check: 'BC181', cell: 'BE181', rest_cell: 'P182' },
  },
  road_access: {
    road_ownership: { type: 'text', cell: 'AB195' },
    road_type: { type: 'text', cell: 'AK195' },
    road_width: { type: 'text', cell: 'AV195', strip: 'm' },
    frontage_length: { type: 'text', cell: 'BD195', strip: 'm' },
    private_road_burden: {
      type: 'check',
      cells: { '有': 'P250', '無': 'K250' },
    },
    private_road_change: { type: 'check', cells: { '原則としてできない': 'AA219', 'できる': 'AP219' } },
    // 接道の2本目・3本目（同じ表の2行目・3行目）と、私道負担の面積・共有持分・負担金・備考
    road_direction: { type: 'text', cell: 'S195', strip: '側' },
    road2_direction: { type: 'text', cell: 'S196', strip: '側' },
    road2_ownership: { type: 'text', cell: 'AB196' },
    road2_type: { type: 'text', cell: 'AK196' },
    road2_width: { type: 'text', cell: 'AV196', strip: 'm' },
    road2_length: { type: 'text', cell: 'BD196', strip: 'm' },
    road3_direction: { type: 'text', cell: 'S197', strip: '側' },
    road3_ownership: { type: 'text', cell: 'AB197' },
    road3_type: { type: 'text', cell: 'AK197' },
    road3_width: { type: 'text', cell: 'AV197', strip: 'm' },
    road3_length: { type: 'text', cell: 'BD197', strip: 'm' },
    private_road_area: { type: 'text', cell: 'X250', strip: '㎡' },
    private_road_share_denominator: { type: 'text', cell: 'AL250' },
    private_road_share_numerator: { type: 'text', cell: 'AT250' },
    private_road_burden_amount: { type: 'text', cell: 'BB250', strip: '円' },
    private_road_note: { type: 'longtext', cell: 'J252' },
  },
  // 3(2) 都市計画法・建築基準法以外の法令に基づく制限（①法令名の□・制限の内容・備考）
  other_laws: {
    law_names: { type: 'designation_checks', cells: buildOtherLawCells('土地') },
    law_restriction_details: { type: 'longtext', cell: 'O238' },
    law_note: { type: 'longtext', cell: 'O239' },
  },
  hazard: {
    developed_land_disaster: {
      type: 'check',
      cells: { '外': 'Y255', '内': 'AD255' },
      aliases: HAZARD_ZONE_ALIASES,
    },
    landslide_warning: {
      type: 'check',
      cells: { '外': 'AF258', '内': 'AK258' },
      aliases: HAZARD_ZONE_ALIASES,
    },
    landslide_special: {
      type: 'check',
      cells: { '外': 'AF259', '内': 'AK259' },
      aliases: HAZARD_ZONE_ALIASES,
    },
    tsunami_warning: {
      type: 'check',
      cells: { '外': 'AF262', '内': 'AK262' },
      aliases: HAZARD_ZONE_ALIASES,
    },
    tsunami_special: {
      type: 'check',
      cells: { '外': 'AF263', '内': 'AK263' },
      aliases: HAZARD_ZONE_ALIASES,
    },
    flood_map: {
      type: 'check',
      cells: { '有': 'X267', '無': 'AV267' },
    },
    inland_water_map: {
      type: 'check',
      cells: { '有': 'X268', '無': 'AV268' },
    },
    storm_surge_map: {
      type: 'check',
      cells: { '有': 'X269', '無': 'AV269' },
    },
  },
  termination: {
    deposit_termination: { type: 'article', cell: 'AO333', check: 'B333' },
    loss_damage: { type: 'article', cell: 'AO334', check: 'B334' },
    breach: { type: 'article', cell: 'AO335', check: 'B335' },
    antisocial: { type: 'article', cell: 'AO336', check: 'B336' },
    loan_condition: { type: 'article', cell: 'AO337', check: 'B337' },
    nonconformity: { type: 'article', cell: 'AO338', check: 'B338' },
    damages: { type: 'check', cells: { '有': 'G345', '無': 'G346' } },
    damages_articles: { type: 'articles', cells: ['AA345', 'AI345'] },
  },
  cover: {
    explain_date: { type: 'reiwa_date', year: 'AX4', month: 'BB4', day: 'BF4' },
    buyer_name: { type: 'longtext', cell: 'N6' },
    seller_name_cover: { type: 'longtext', cell: 'AS6' },
    company_address: { type: 'longtext', cell: 'M12' },
    company_tel: { type: 'longtext', cell: 'M13' },
    company_name: { type: 'longtext', cell: 'M14' },
    company_representative: { type: 'longtext', cell: 'M15' },
    license_authority: { type: 'longtext', cell: 'M17' },
    license_renewal: { type: 'longtext', cell: 'W17' },
    license_number: { type: 'longtext', cell: 'AA17' },
    agent_name: { type: 'longtext', cell: 'M18' },
    agent_reg_pref: { type: 'longtext', cell: 'N19' },
    agent_reg_number: { type: 'longtext', cell: 'W19' },
    agent_office_name: { type: 'longtext', cell: 'M20' },
    agent_office_address: { type: 'longtext', cell: 'M21' },
    agent_office_tel: { type: 'longtext', cell: 'M22' },
    deal_type: { type: 'longtext', cell: 'F23' },
    seller_address: { type: 'longtext', cell: 'K35' },
    seller_name: { type: 'longtext', cell: 'K36' },
    same_as_owner: { type: 'check', cells: { '同じ': 'L37' } },
    guarantee_branch: { type: 'longtext', cell: 'G28' },
  },
  others: {
    text: { type: 'plaintext', cell: 'B410' },
  },
  attachments: {
    list: {
      type: 'attachments',
      preset: [
        { names: ['売買契約書（案）'], check: 'B399' },
        { names: ['土地登記事項証明書'], check: 'B400' },
        { names: ['公図'], check: 'B401' },
        { names: ['重要事項説明書説明資料'], check: 'B402' },
      ],
      extra: [
        { check: 'B403', cell: 'G403' },
        { check: 'B404', cell: 'G404' },
        { check: 'B405', cell: 'G405' },
        { check: 'B406', cell: 'G406' },
        { check: 'AG399', cell: 'AK399' },
        { check: 'AG400', cell: 'AK400' },
        { check: 'AG401', cell: 'AK401' },
        { check: 'AG402', cell: 'AK402' },
        { check: 'AG403', cell: 'AK403' },
        { check: 'AG404', cell: 'AK404' },
        { check: 'AG405', cell: 'AK405' },
        { check: 'AG406', cell: 'AK406' },
      ],
    },
  },
}

// 戸建（土地建物の売買・交換用）。
// building の floor_area は floors 型で1〜3階の階別欄と計の欄に分けて転記する（4階以上ある場合は書かない）。
// built_date は wareki_date 型で元号・年・月の欄に分けて転記する（書式に日の欄がないため日は書かない）。
const EXCEL_MAP_HOUSE = {
  property_info: {
    parcels: {
      type: 'parcels',
      rows: [42, 44, 46, 48, 50],
      cols: { address: 'H', lot_number: 'AC', land_category: 'AL', registered_area: 'AW', share: 'BE' },
      strip: { registered_area: '㎡' },
      totalCount: 'AH52',
      totalArea: 'BA52',
      extraCount: 'N52',
    },
  },
  rights: {
    owner_address: { type: 'longtext', cell: 'V90' },
    owner_name: { type: 'longtext', cell: 'V91' },
    registry_date: { type: 'reiwa_date', year: 'AB89', month: 'AF89', day: 'AJ89' },
    ownership_restrictions: { type: 'rights', has: 'K96', none: 'P96', items: { '差押登記': 'V92', '仮差押': 'V93', '仮処分': 'V94', '所有権移転仮登記': 'V95' }, other: { check: 'V96', text: 'Y96' } },
    ownership_restrictions_detail: { type: 'rights_detail', cell: 'AH92', refCheck: 'AQ89' },
    other_rights: { type: 'rights', has: 'K102', none: 'P102', items: { '地上権': 'V98', '抵当権': 'V99', '根抵当権': 'V100', '賃借権': 'V101' }, other: { check: 'V102', text: 'Y102' } },
    other_rights_detail: { type: 'rights_detail', cell: 'AH98', refCheck: 'AQ89' },
    building_owner_address: { type: 'longtext', cell: 'V104' },
    building_owner_name: { type: 'longtext', cell: 'V105' },
    building_ownership_restrictions: { type: 'rights', has: 'K110', none: 'P110', items: { '差押登記': 'V106', '仮差押': 'V107', '仮処分': 'V108', '所有権移転仮登記': 'V109' }, other: { check: 'V110', text: 'Y110' } },
    building_ownership_restrictions_detail: { type: 'rights_detail', cell: 'AH106', refCheck: 'AQ89' },
    building_other_rights: { type: 'rights', has: 'K115', none: 'P115', items: { '抵当権': 'V112', '根抵当権': 'V113', '賃借権': 'V114' }, other: { check: 'V115', text: 'Y115' } },
    building_other_rights_detail: { type: 'rights_detail', cell: 'AH112', refCheck: 'AQ89' },
  },
  zoning: {
    area_division: {
      type: 'check',
      cells: {
        '市街化区域': 'U139',
        '市街化調整区域': 'AE139',
        '非線引き区域': 'U140',
        '準都市計画区域': 'U141',
        '都市計画区域外': 'U142',
      },
    },
    city_planning_restriction: {
      type: 'check',
      cells: { '有': 'Q154', '無': 'Q159' },
    },
    use_district: { type: 'text', cell: 'Q160' },
    // 用途地域から道路斜線・隣地斜線・北側斜線の有無を決めて書く（AIの読み取りは使わない）
    height_slope: { type: 'slope_by_zoning', source: 'use_district', cells: { road: 'X190', adjacent: 'AJ190', north: 'AV190' } },
    // 地域地区等：書類で指定のある言葉ごとに☑を付ける（風致地区は④の欄。地区計画は⑨、景観計画区域は(2)の景観法、立地適正化計画区域は(2)の都市再生特別措置法）
    district_designations: {
      type: 'designation_checks',
      cells: {
        '特別用途地区': 'Q162',
        '特定用途制限地域': 'Q163',
        '高層住居誘導地区': 'Q164',
        '高度地区': 'AD164',
        '高度利用地区': 'AZ164',
        '防火地域': 'Q165',
        '準防火地域': 'Y165',
        '特定防災街区整備地区': 'AH165',
        '風致地区': 'AV165',
        '地区計画': 'Z196',
        '景観計画区域': 'H239',
        '立地適正化計画区域': 'V251',
      },
    },
    // 高度地区の種類は「15m地区」の m を残すため単位は消さない。値がないときは、地域地区等に「高度地区」があるときだけ空欄として数える
    height_district_type: { type: 'height_district_text', source: 'district_designations', cell: 'AN164' },
    building_coverage: { type: 'text', cell: 'Z168', strip: '%' },
    floor_area_ratio: { type: 'text', cell: 'AA177', strip: '%' },
    // ⑦ 日影規制・絶対高さ制限、⑧ 外壁後退距離・敷地面積の最低限度、⑨ 条例・その他の制限
    // 絶対高さ制限は「有（10m）」のように括弧も値の一部なので、括弧を削らない longtext にする
    shadow_regulation: { type: 'text', cell: 'BF190' },
    absolute_height_limit: { type: 'longtext', cell: 'AW191' },
    wall_setback: { type: 'check_text', check: 'P193', cell: 'BB193' },
    min_site_area: { type: 'check_text', check: 'P194', cell: 'AF194', strip: '㎡' },
    ordinance_zones: { type: 'designation_checks', cells: { '災害危険区域': 'P196', '地区計画': 'Z196', '建築協定区域': 'AK196', '風致地区': 'AU196' } },
    // その他の区域名は1つ目を「その他」の□と欄に、2つ目以降を下の行に「☑区域名」で並べる（ordinance_detail は転記しない）
    ordinance_other: { type: 'check_list', check: 'BC196', cell: 'BE196', rest_cell: 'P197' },
  },
  road_access: {
    road_ownership: { type: 'text', cell: 'AB210' },
    road_type: { type: 'text', cell: 'AK210' },
    road_width: { type: 'text', cell: 'AV210', strip: 'm' },
    frontage_length: { type: 'text', cell: 'BD210', strip: 'm' },
    private_road_burden: {
      type: 'check',
      cells: { '有': 'P268', '無': 'K268' },
    },
    private_road_change: { type: 'check', cells: { '原則としてできない': 'AA235', 'できる': 'AP235' } },
    // 接道の2本目・3本目（同じ表の2行目・3行目）と、私道負担の面積・共有持分・負担金・備考
    road_direction: { type: 'text', cell: 'S210', strip: '側' },
    road2_direction: { type: 'text', cell: 'S211', strip: '側' },
    road2_ownership: { type: 'text', cell: 'AB211' },
    road2_type: { type: 'text', cell: 'AK211' },
    road2_width: { type: 'text', cell: 'AV211', strip: 'm' },
    road2_length: { type: 'text', cell: 'BD211', strip: 'm' },
    road3_direction: { type: 'text', cell: 'S212', strip: '側' },
    road3_ownership: { type: 'text', cell: 'AB212' },
    road3_type: { type: 'text', cell: 'AK212' },
    road3_width: { type: 'text', cell: 'AV212', strip: 'm' },
    road3_length: { type: 'text', cell: 'BD212', strip: 'm' },
    private_road_area: { type: 'text', cell: 'X268', strip: '㎡' },
    private_road_share_denominator: { type: 'text', cell: 'AL268' },
    private_road_share_numerator: { type: 'text', cell: 'AT268' },
    private_road_burden_amount: { type: 'text', cell: 'BB268', strip: '円' },
    private_road_note: { type: 'longtext', cell: 'J270' },
  },
  // 3(2) 都市計画法・建築基準法以外の法令に基づく制限（①法令名の□・制限の内容・備考）
  other_laws: {
    law_names: { type: 'designation_checks', cells: buildOtherLawCells('戸建') },
    law_restriction_details: { type: 'longtext', cell: 'O255' },
    law_note: { type: 'longtext', cell: 'O256' },
  },
  hazard: {
    developed_land_disaster: {
      type: 'check',
      cells: { '外': 'Y273', '内': 'AD273' },
      aliases: HAZARD_ZONE_ALIASES,
    },
    landslide_warning: {
      type: 'check',
      cells: { '外': 'AF276', '内': 'AK276' },
      aliases: HAZARD_ZONE_ALIASES,
    },
    landslide_special: {
      type: 'check',
      cells: { '外': 'AF277', '内': 'AK277' },
      aliases: HAZARD_ZONE_ALIASES,
    },
    tsunami_warning: {
      type: 'check',
      cells: { '外': 'AF280', '内': 'AK280' },
      aliases: HAZARD_ZONE_ALIASES,
    },
    tsunami_special: {
      type: 'check',
      cells: { '外': 'AF281', '内': 'AK281' },
      aliases: HAZARD_ZONE_ALIASES,
    },
    flood_map: {
      type: 'check',
      cells: { '有': 'X285', '無': 'AV285' },
    },
    inland_water_map: {
      type: 'check',
      cells: { '有': 'X286', '無': 'AV286' },
    },
    storm_surge_map: {
      type: 'check',
      cells: { '有': 'X287', '無': 'AV287' },
    },
  },
  building: {
    building_type: { type: 'text', cell: 'O78' },
    structure: { type: 'text', cell: 'O79' },
    building_location: { type: 'text', cell: 'O76' },
    house_number: { type: 'text', cell: 'AV76' },
    residence_indication: { type: 'text', cell: 'O77' },
    roof: { type: 'text', cell: 'AI79' },
    storeys: { type: 'text', cell: 'BC79' },
    floor_area: { type: 'floors', cells: ['R81', 'AB81', 'AL81'], total: 'BC82' },
    built_date: { type: 'wareki_date', era: 'J84', year: 'N84', month: 'S84' },
  },
  termination: {
    deposit_termination: { type: 'article', cell: 'AO427', check: 'B427' },
    loss_damage: { type: 'article', cell: 'AO428', check: 'B428' },
    breach: { type: 'article', cell: 'AO429', check: 'B429' },
    antisocial: { type: 'article', cell: 'AO430', check: 'B430' },
    loan_condition: { type: 'article', cell: 'AO431', check: 'B431' },
    nonconformity: { type: 'article', cell: 'AO432', check: 'B432' },
    damages: { type: 'check', cells: { '有': 'G439', '無': 'G440' } },
    damages_articles: { type: 'articles', cells: ['AA439', 'AI439'] },
  },
  cover: {
    building_kind: { type: 'check', cells: { '土地付建物': 'X4', '借地権付建物': 'AH4' } },
    explain_date: { type: 'reiwa_date', year: 'AX5', month: 'BB5', day: 'BF5' },
    buyer_name: { type: 'longtext', cell: 'N7' },
    seller_name_cover: { type: 'longtext', cell: 'AS7' },
    company_address: { type: 'longtext', cell: 'M13' },
    company_tel: { type: 'longtext', cell: 'M14' },
    company_name: { type: 'longtext', cell: 'M15' },
    company_representative: { type: 'longtext', cell: 'M16' },
    license_authority: { type: 'longtext', cell: 'M18' },
    license_renewal: { type: 'longtext', cell: 'W18' },
    license_number: { type: 'longtext', cell: 'AA18' },
    agent_name: { type: 'longtext', cell: 'M19' },
    agent_reg_pref: { type: 'longtext', cell: 'N20' },
    agent_reg_number: { type: 'longtext', cell: 'W20' },
    agent_office_name: { type: 'longtext', cell: 'M21' },
    agent_office_address: { type: 'longtext', cell: 'M22' },
    agent_office_tel: { type: 'longtext', cell: 'M23' },
    deal_type: { type: 'longtext', cell: 'F24' },
    seller_address: { type: 'longtext', cell: 'K36' },
    seller_name: { type: 'longtext', cell: 'K37' },
    same_as_owner: { type: 'check', cells: { '同じ': 'L38' } },
    guarantee_branch: { type: 'longtext', cell: 'G29' },
  },
  others: {
    text: { type: 'plaintext', cell: 'B504' },
  },
  attachments: {
    list: {
      type: 'attachments',
      preset: [
        { names: ['売買契約書（案）'], check: 'B493' },
        { names: ['土地登記事項証明書'], check: 'B494' },
        { names: ['建物登記事項証明書'], check: 'B495' },
        { names: ['公図'], check: 'B496' },
        { names: ['重要事項説明書説明資料'], check: 'B497' },
      ],
      extra: [
        { check: 'B498', cell: 'G498' },
        { check: 'B499', cell: 'G499' },
        { check: 'B500', cell: 'G500' },
        { check: 'AG493', cell: 'AK493' },
        { check: 'AG494', cell: 'AK494' },
        { check: 'AG495', cell: 'AK495' },
        { check: 'AG496', cell: 'AK496' },
        { check: 'AG497', cell: 'AK497' },
        { check: 'AG498', cell: 'AK498' },
        { check: 'AG499', cell: 'AK499' },
        { check: 'AG500', cell: 'AK500' },
      ],
    },
  },
  // 建物の調査・書類（住宅性能評価・石綿・建物状況調査・書類の保存・耐震）
  building_records: {
    // 1つの値で複数の□に☑を付ける（「有」の□と、評価書の種類の□）
    performance_evaluation: { type: 'check', cells: { '設計': ['U295', 'Y295'], '建設': ['U295', 'AO295'], '設計・建設': ['U295', 'Y295', 'AO295'], '無': 'BD295' } },
    asbestos_record: { type: 'check', cells: { '有': 'C304', '無': 'C300', '不明': 'C302' } },
    asbestos_inquiry: { type: 'designation_checks', cells: { '売主': 'N302', '施工会社': 'N303' } },
    asbestos_inquiry_builder: { type: 'longtext', cell: 'W303' },
    asbestos_survey_date: { type: 'wareki_date', era: 'AI307', year: 'AL307', month: 'AP307', day: 'AT307' },
    asbestos_survey_org: { type: 'longtext', cell: 'Y308' },
    asbestos_survey_scope: { type: 'longtext', cell: 'Y309' },
    asbestos_used: { type: 'check', cells: { '有': 'AD310', '無': 'AJ310' } },
    asbestos_location: { type: 'longtext', cell: 'O313' },
    asbestos_note: { type: 'longtext', cell: 'N316' },
    inspection_done: { type: 'check', cells: { '有': 'N319', '無': 'N320' } },
    inspection_inquiry: { type: 'designation_checks', cells: { '売主': 'N323' } },
    inspection_note: { type: 'longtext', cell: 'N324' },
    confirmation_doc: { type: 'check', cells: { '有': 'BD329', '無': 'BI329' } },
    confirmation_date: { type: 'wareki_date', era: 'J330', year: 'M330', month: 'Q330', day: 'U330' },
    confirmation_number: { type: 'longtext', cell: 'AF330' },
    inspection_certificate_doc: { type: 'check', cells: { '有': 'BD331', '無': 'BI331' } },
    inspection_certificate_date: { type: 'wareki_date', era: 'J332', year: 'M332', month: 'Q332', day: 'U332' },
    inspection_certificate_number: { type: 'longtext', cell: 'AF332' },
    extension_confirmation_doc: { type: 'check', cells: { '有': 'BD333', '無': 'BI333' } },
    extension_inspection_doc: { type: 'check', cells: { '有': 'BD334', '無': 'BI334' } },
    inspection_report_doc: { type: 'check', cells: { '有': 'BD335', '無': 'BI335' } },
    existing_performance_doc: { type: 'check', cells: { '有': 'BD337', '無': 'BI337' } },
    periodic_report_doc: { type: 'check', cells: { '有': 'BD339', '無': 'BI339' } },
    seismic_diagnosis_doc: { type: 'check', cells: { '有': 'BD341', '無': 'BI341' } },
    seismic_new_standard: { type: 'check', cells: { '有': 'BD343', '無': 'BI343' } },
    seismic_grade: { type: 'check', cells: { '1以上': 'BD344', '0': 'BD345' } },
    built_before_1981: { type: 'check', cells: { '該当する': 'B346', '該当しない': 'B347' } },
    defect_insurance_doc: { type: 'check', cells: { '有': 'BD346', '無': 'BI346' } },
    seismic_certificate_doc: { type: 'check', cells: { '有': 'BD347', '無': 'BI347' } },
    other_document: { type: 'check', cells: { '有': 'BD348', '無': 'BI348' } },
    other_document_name: { type: 'longtext', cell: 'T348' },
    documents_inquiry: { type: 'designation_checks', cells: { '売主': 'B350' } },
    documents_note: { type: 'longtext', cell: 'H351' },
  },
}

// マンション（区分所有建物の売買・交換用）。
// property_info は敷地の表示①、rights は建物の権利部（甲区）、building は専有部分の建物の表示に転記する。
// building.built_date は wareki_date 型で元号・年・月・日の欄に分けて転記する。
// 滞納額は、様式の4つの欄（当該住戸・当該管理組合 × 修繕積立金・管理費）に合わせて項目を分けて転記する
// （unit_repair_fund_arrears・association_repair_fund_arrears・unit_management_fee_arrears・association_management_fee_arrears）。
// 駐車場使用料などその他の費用（other_fees_detail）は専用の欄がないため、(7) 通常の管理費用の備考に書く。
// 次の項目は単一セルのテキスト転記と書式が合わず誤記載になるため、意図的にマッピングしない。
// - management.site_rights：記入欄が参照注記のみ
// 専用使用権の表（15(4) ①②）は、1行を全角の「／」で区切った値（eu_*）を row_split 型で行の各欄に分けて転記する。
const EXCEL_MAP_MANSION = {
  property_info: {
    parcels: {
      type: 'parcels',
      rows: [64, 66, 68, 70],
      cols: { address: 'F', lot_number: 'V', land_category: 'AD', registered_area: 'AO', share: 'BE', site_right_type: 'AX' },
      strip: { registered_area: '㎡' },
      // 敷地権の種類は「借地権（地上権）」のように括弧も値の一部なので、括弧より後ろを落とさない
      keepParenthetical: ['site_right_type'],
      totalCount: 'O72',
      totalArea: 'AO72',
      // 区分所有建物の書式は1筆でも合計筆数・登記簿面積合計を書く
      writeTotalsForSingle: true,
    },
    site_right_registered: { type: 'site_right', cells: { '有': 'T59', '無': 'AF59' }, headers: ['AX60', 'AX62', 'BE62'], headerText: { '有': '敷地権', '無': '敷地利用権' } },
    regulated_site: { type: 'check', cells: { '無': 'M75', '有': 'R75' } },
    surveyed_area: { type: 'text', cell: 'AO73', strip: '㎡' },
    building_confirmation_area: { type: 'text', cell: 'AO74', strip: '㎡' },
  },
  rights: {
    owner_address: { type: 'longtext', cell: 'V82' },
    owner_name: { type: 'longtext', cell: 'V83' },
    registry_date: { type: 'reiwa_date', year: 'AB81', month: 'AF81', day: 'AJ81' },
    ownership_restrictions: { type: 'rights', has: 'K88', none: 'P88', items: { '差押登記': 'V84', '仮差押': 'V85', '仮処分': 'V86', '所有権移転仮登記': 'V87' }, other: { check: 'V88', text: 'Y88' } },
    ownership_restrictions_detail: { type: 'rights_detail', cell: 'AH84', refCheck: 'AQ81' },
    other_rights: { type: 'rights', has: 'K93', none: 'P93', items: { '抵当権': 'V90', '根抵当権': 'V91', '賃借権': 'V92' }, other: { check: 'V93', text: 'Y93' } },
    other_rights_detail: { type: 'rights_detail', cell: 'AH90', refCheck: 'AQ81' },
  },
  zoning: {
    area_division: {
      type: 'check',
      cells: {
        '市街化区域': 'U130',
        '市街化調整区域': 'AE130',
        '非線引き区域': 'U131',
        '準都市計画区域': 'U132',
        '都市計画区域外': 'U133',
      },
    },
    city_planning_restriction: {
      type: 'check',
      cells: { '有': 'Q145', '無': 'Q150' },
    },
    use_district: { type: 'text', cell: 'Q151' },
    // 用途地域から道路斜線・隣地斜線・北側斜線の有無を決めて書く（AIの読み取りは使わない）
    height_slope: { type: 'slope_by_zoning', source: 'use_district', cells: { road: 'X181', adjacent: 'AJ181', north: 'AV181' } },
    // 地域地区等：書類で指定のある言葉ごとに☑を付ける（風致地区は④の欄。地区計画は⑨、景観計画区域は(2)の景観法、立地適正化計画区域は(2)の都市再生特別措置法）
    district_designations: {
      type: 'designation_checks',
      cells: {
        '特別用途地区': 'Q153',
        '特定用途制限地域': 'Q154',
        '高層住居誘導地区': 'Q155',
        '高度地区': 'AD155',
        '高度利用地区': 'AZ155',
        '防火地域': 'Q156',
        '準防火地域': 'Y156',
        '特定防災街区整備地区': 'AH156',
        '風致地区': 'AV156',
        '地区計画': 'Z187',
        '景観計画区域': 'H230',
        '立地適正化計画区域': 'V242',
      },
    },
    // 高度地区の種類は「15m地区」の m を残すため単位は消さない。値がないときは、地域地区等に「高度地区」があるときだけ空欄として数える
    height_district_type: { type: 'height_district_text', source: 'district_designations', cell: 'AN155' },
    building_coverage: { type: 'text', cell: 'Z159', strip: '%' },
    floor_area_ratio: { type: 'text', cell: 'AA168', strip: '%' },
    // ⑦ 日影規制・絶対高さ制限、⑧ 外壁後退距離・敷地面積の最低限度、⑨ 条例・その他の制限
    // 絶対高さ制限は「有（10m）」のように括弧も値の一部なので、括弧を削らない longtext にする
    shadow_regulation: { type: 'text', cell: 'BF181' },
    absolute_height_limit: { type: 'longtext', cell: 'AW182' },
    wall_setback: { type: 'check_text', check: 'P184', cell: 'BB184' },
    min_site_area: { type: 'check_text', check: 'P185', cell: 'AF185', strip: '㎡' },
    ordinance_zones: { type: 'designation_checks', cells: { '災害危険区域': 'P187', '地区計画': 'Z187', '建築協定区域': 'AK187', '風致地区': 'AU187' } },
    // その他の区域名は1つ目を「その他」の□と欄に、2つ目以降を下の行に「☑区域名」で並べる（ordinance_detail は転記しない）
    ordinance_other: { type: 'check_list', check: 'BC187', cell: 'BE187', rest_cell: 'P188' },
  },
  road_access: {
    road_direction: { type: 'text', cell: 'S201', strip: '側' },
    road_ownership: { type: 'text', cell: 'AB201' },
    road_type: { type: 'text', cell: 'AK201' },
    road_width: { type: 'text', cell: 'AV201', strip: 'm' },
    frontage_length: { type: 'text', cell: 'BD201', strip: 'm' },
    private_road_burden: {
      type: 'check',
      cells: { '有': 'P259', '無': 'K259' },
    },
    private_road_area: { type: 'text', cell: 'X259', strip: '㎡' },
    // 接道の2本目・3本目（同じ表の2行目・3行目）と、私道負担の共有持分・負担金・備考
    road2_direction: { type: 'text', cell: 'S202', strip: '側' },
    road2_ownership: { type: 'text', cell: 'AB202' },
    road2_type: { type: 'text', cell: 'AK202' },
    road2_width: { type: 'text', cell: 'AV202', strip: 'm' },
    road2_length: { type: 'text', cell: 'BD202', strip: 'm' },
    road3_direction: { type: 'text', cell: 'S203', strip: '側' },
    road3_ownership: { type: 'text', cell: 'AB203' },
    road3_type: { type: 'text', cell: 'AK203' },
    road3_width: { type: 'text', cell: 'AV203', strip: 'm' },
    road3_length: { type: 'text', cell: 'BD203', strip: 'm' },
    private_road_share_denominator: { type: 'text', cell: 'AL259' },
    private_road_share_numerator: { type: 'text', cell: 'AT259' },
    private_road_burden_amount: { type: 'text', cell: 'BB259', strip: '円' },
    private_road_note: { type: 'longtext', cell: 'J261' },
  },
  // 3(2) 都市計画法・建築基準法以外の法令に基づく制限（①法令名の□・制限の内容・備考）
  other_laws: {
    law_names: { type: 'designation_checks', cells: buildOtherLawCells('マンション') },
    law_restriction_details: { type: 'longtext', cell: 'O246' },
    law_note: { type: 'longtext', cell: 'O247' },
  },
  hazard: {
    developed_land_disaster: {
      type: 'check',
      cells: { '外': 'Y264', '内': 'AD264' },
      aliases: HAZARD_ZONE_ALIASES,
    },
    landslide_warning: {
      type: 'check',
      cells: { '外': 'AF267', '内': 'AK267' },
      aliases: HAZARD_ZONE_ALIASES,
    },
    landslide_special: {
      type: 'check',
      cells: { '外': 'AF268', '内': 'AK268' },
      aliases: HAZARD_ZONE_ALIASES,
    },
    tsunami_warning: {
      type: 'check',
      cells: { '外': 'AF271', '内': 'AK271' },
      aliases: HAZARD_ZONE_ALIASES,
    },
    tsunami_special: {
      type: 'check',
      cells: { '外': 'AF272', '内': 'AK272' },
      aliases: HAZARD_ZONE_ALIASES,
    },
    flood_map: {
      type: 'check',
      cells: { '有': 'X276', '無': 'AV276' },
    },
    inland_water_map: {
      type: 'check',
      cells: { '有': 'X277', '無': 'AV277' },
    },
    storm_surge_map: {
      type: 'check',
      cells: { '有': 'X278', '無': 'AV278' },
    },
  },
  building: {
    building_type: { type: 'text', cell: 'M49' },
    structure: { type: 'text', cell: 'M50' },
    floor_area: { type: 'text', cell: 'AD52', strip: '㎡' },
    building_name: { type: 'longtext', cell: 'K40' },
    floor_number: { type: 'text', cell: 'AX40' },
    room_number: { type: 'text', cell: 'BD40' },
    residence_indication: { type: 'text', cell: 'K41' },
    building_location: { type: 'text', cell: 'M44' },
    whole_structure: { type: 'text', cell: 'M45' },
    above_ground_floors: { type: 'text', cell: 'Q46' },
    underground_floors: { type: 'text', cell: 'AC46', skipZero: true },
    total_floor_area: { type: 'sum', cell: 'M47' },
    built_date: { type: 'wareki_date', era: 'AS47', year: 'AW47', month: 'BB47', day: 'BG47' },
    house_number: { type: 'text', cell: 'M48' },
    unit_name: { type: 'longtext', cell: 'AS48' },
    storeys: { type: 'text', cell: 'AM50' },
    floor_area_wall: { type: 'text', cell: 'Q52', strip: '㎡' },
    whole_roof: { type: 'text', cell: 'AK45' },
  },
  management: {
    management_fee: { type: 'text', cell: 'J457', strip: '円' },
    repair_fund: { type: 'text', cell: 'W445', strip: '円' },
    repair_fund_total: { type: 'text', cell: 'W448', strip: '円' },
    // 滞納額。(6) の当該住戸（445行）・当該管理組合（448行）、(7) の当該住戸・当該管理組合（460行）
    unit_repair_fund_arrears: { type: 'text', cell: 'AI445', strip: '円' },
    association_repair_fund_arrears: { type: 'text', cell: 'AI448', strip: '円' },
    unit_management_fee_arrears: { type: 'text', cell: 'Q460', strip: '円' },
    association_management_fee_arrears: { type: 'text', cell: 'AK460', strip: '円' },
    // 駐車場使用料などその他の費用の月額と滞納額は、(7) 通常の管理費用の備考に書く
    other_fees_detail: { type: 'longtext', cell: 'G462' },
    // 会社名の「（株）」や住所の括弧を残すため、括弧・単位を削らない longtext にする（説明文らしい値は書かない）
    management_company: { type: 'longtext', cell: 'W468' },
    // 15 (2) 共用部分に関する規約等の定め
    common_area_rules_exist: { type: 'check', cells: { 有: 'AD404', 無: 'AI404' } },
    common_area_rules_article: { type: 'articles', cells: ['AL405'] },
    common_share_basis: { type: 'check', cells: { 専有部分の床面積の割合: 'L406', その他: 'L407' } },
    common_share_other: { type: 'longtext', cell: 'AB407' },
    // 15 (3) 専有部分の用途その他の利用の制限に関する規約等の定め
    use_restriction_exist: { type: 'check', cells: { 有: 'AT409', 無: 'AY409' } },
    use_purpose: { type: 'text', cell: 'L410' },
    use_purpose_detail: { type: 'longtext', cell: 'W410' },
    use_purpose_article: { type: 'articles', cells: ['BA410'] },
    // 値があれば□に☑を付け、（　）内に内容を書く。値がなければどちらも書かない
    pet_restriction: { type: 'check_text', check: 'L411', cell: 'V411' },
    instrument_restriction: { type: 'check_text', check: 'L412', cell: 'V412' },
    flooring_restriction: { type: 'check_text', check: 'L413', cell: 'Z413' },
    other_use_restriction: { type: 'check_text', check: 'L414', cell: 'S414' },
    use_restriction_article: { type: 'articles', cells: ['BA412'] },
    // 15 (4) 専用使用権に関する規約等の定め（一覧表は別に扱う）
    exclusive_use_right_exist: { type: 'check', cells: { 有: 'AJ416', 無: 'AE416' } },
    exclusive_use_right_article: { type: 'articles', cells: ['AW416'] },
    exclusive_use_note: { type: 'longtext', cell: 'F433' },
    // 15 (4) ① 一棟の建物及びその敷地の専用使用権の表（有無／使用できる者の範囲／使用料の有無／使用料の帰属先／備考）
    eu_balcony: { type: 'row_split', cells: ['M419', 'Q419', 'AE419', 'AI419', 'AY419'] },
    eu_parking: { type: 'row_split', cells: ['M420', 'Q420', 'AE420', 'AI420', 'AY420'] },
    eu_bicycle: { type: 'row_split', cells: ['M421', 'Q421', 'AE421', 'AI421', 'AY421'] },
    eu_garden: { type: 'row_split', cells: ['M422', 'Q422', 'AE422', 'AI422', 'AY422'] },
    eu_storage: { type: 'row_split', cells: ['M423', 'Q423', 'AE423', 'AI423', 'AY423'] },
    eu_roof_balcony: { type: 'row_split', cells: ['M424', 'Q424', 'AE424', 'AI424', 'AY424'] },
    // 名称の欄が空いている行（名称／有無／使用できる者の範囲／使用料の有無／使用料の帰属先／備考）
    eu_other1: { type: 'row_split', cells: ['B425', 'M425', 'Q425', 'AE425', 'AI425', 'AY425'] },
    eu_other2: { type: 'row_split', cells: ['B426', 'M426', 'Q426', 'AE426', 'AI426', 'AY426'] },
    // 15 (4) ② 対象物件に付随する専用使用権（名称／使用部分・面積・期間・料金等／条番号）
    // 1行目の名称の欄（B430）は様式に「バルコニー」と印刷済みのため、名称は書かない（null）
    eu_unit1: { type: 'row_split', cells: [null, 'M430', 'BD430'] },
    eu_unit2: { type: 'row_split', cells: ['B431', 'M431', 'BD431'] },
    eu_unit3: { type: 'row_split', cells: ['B432', 'M432', 'BD432'] },
    // 15 (10) 建物の維持修繕の実施状況の記録
    common_area_record_exist: { type: 'check', cells: { 有: 'L476', 無: 'L477' } },
    common_area_record_detail: { type: 'longtext', cell: 'P476' },
    unit_record_exist: { type: 'check', cells: { 有: 'L478', 無: 'L479' } },
    unit_record_detail: { type: 'longtext', cell: 'P478' },
  },
  termination: {
    deposit_termination: { type: 'article', cell: 'AO510', check: 'B510' },
    loss_damage: { type: 'article', cell: 'AO511', check: 'B511' },
    breach: { type: 'article', cell: 'AO512', check: 'B512' },
    antisocial: { type: 'article', cell: 'AO513', check: 'B513' },
    loan_condition: { type: 'article', cell: 'AO514', check: 'B514' },
    nonconformity: { type: 'article', cell: 'AO515', check: 'B515' },
    damages: { type: 'check', cells: { '有': 'G522', '無': 'G523' } },
    damages_articles: { type: 'articles', cells: ['AA522', 'AI522'] },
  },
  cover: {
    explain_date: { type: 'reiwa_date', year: 'AX4', month: 'BB4', day: 'BF4' },
    buyer_name: { type: 'longtext', cell: 'N6' },
    seller_name_cover: { type: 'longtext', cell: 'AS6' },
    company_address: { type: 'longtext', cell: 'M12' },
    company_tel: { type: 'longtext', cell: 'M13' },
    company_name: { type: 'longtext', cell: 'M14' },
    company_representative: { type: 'longtext', cell: 'M15' },
    license_authority: { type: 'longtext', cell: 'M17' },
    license_renewal: { type: 'longtext', cell: 'W17' },
    license_number: { type: 'longtext', cell: 'AA17' },
    agent_name: { type: 'longtext', cell: 'M18' },
    agent_reg_pref: { type: 'longtext', cell: 'N19' },
    agent_reg_number: { type: 'longtext', cell: 'W19' },
    agent_office_name: { type: 'longtext', cell: 'M20' },
    agent_office_address: { type: 'longtext', cell: 'M21' },
    agent_office_tel: { type: 'longtext', cell: 'M22' },
    deal_type: { type: 'longtext', cell: 'F23' },
    seller_address: { type: 'longtext', cell: 'K35' },
    seller_name: { type: 'longtext', cell: 'K36' },
    same_as_owner: { type: 'check', cells: { '同じ': 'L37' } },
    guarantee_branch: { type: 'longtext', cell: 'G28' },
  },
  others: {
    text: { type: 'plaintext', cell: 'B587' },
  },
  attachments: {
    list: {
      type: 'attachments',
      preset: [
        { names: ['売買契約書（案）'], check: 'B576' },
        { names: ['区分建物全部事項証明書', '建物登記事項証明書'], check: 'B577' },
        { names: ['管理規約'], check: 'B578' },
        { names: ['使用細則'], check: 'B579' },
        { names: ['重要事項説明書説明資料'], check: 'B580' },
        { names: ['管理組合総会議事録'], check: 'B581' },
        { names: ['修繕実施記録'], check: 'B582' },
      ],
      extra: [
        { check: 'B583', cell: 'G583' },
        { check: 'AG576', cell: 'AK576' },
        { check: 'AG577', cell: 'AK577' },
        { check: 'AG578', cell: 'AK578' },
        { check: 'AG579', cell: 'AK579' },
        { check: 'AG580', cell: 'AK580' },
        { check: 'AG581', cell: 'AK581' },
        { check: 'AG582', cell: 'AK582' },
        { check: 'AG583', cell: 'AK583' },
      ],
    },
  },
  // 建物の調査・書類（住宅性能評価・石綿・建物状況調査・書類の保存・耐震）
  building_records: {
    // 1つの値で複数の□に☑を付ける（「有」の□と、評価書の種類の□）
    performance_evaluation: { type: 'check', cells: { '設計': ['U286', 'Y286'], '建設': ['U286', 'AO286'], '設計・建設': ['U286', 'Y286', 'AO286'], '無': 'BD286' } },
    asbestos_record: { type: 'check', cells: { '有': 'C295', '無': 'C291', '不明': 'C293' } },
    asbestos_inquiry: { type: 'designation_checks', cells: { '売主': 'N293', '管理組合': 'N294', '管理業者': 'V294', '施工会社': 'N295' } },
    asbestos_inquiry_manager: { type: 'longtext', cell: 'AD294' },
    asbestos_inquiry_builder: { type: 'longtext', cell: 'W295' },
    asbestos_survey_date: { type: 'wareki_date', era: 'AI299', year: 'AL299', month: 'AP299', day: 'AT299' },
    asbestos_survey_org: { type: 'longtext', cell: 'Y300' },
    asbestos_survey_scope: { type: 'longtext', cell: 'Y301' },
    asbestos_used: { type: 'check', cells: { '有': 'AD302', '無': 'AJ302' } },
    asbestos_location: { type: 'longtext', cell: 'O305' },
    asbestos_note: { type: 'longtext', cell: 'N308' },
    inspection_done: { type: 'check', cells: { '有': 'N311', '無': 'N312' } },
    inspection_inquiry: { type: 'designation_checks', cells: { '売主': 'N315', '管理組合': 'N316', '管理業者': 'V316' } },
    inspection_inquiry_manager: { type: 'longtext', cell: 'AD316' },
    inspection_note: { type: 'longtext', cell: 'N317' },
    confirmation_doc: { type: 'check', cells: { '有': 'BD322', '無': 'BI322' } },
    confirmation_date: { type: 'wareki_date', era: 'J323', year: 'M323', month: 'Q323', day: 'U323' },
    confirmation_number: { type: 'longtext', cell: 'AF323' },
    inspection_certificate_doc: { type: 'check', cells: { '有': 'BD324', '無': 'BI324' } },
    inspection_certificate_date: { type: 'wareki_date', era: 'J325', year: 'M325', month: 'Q325', day: 'U325' },
    inspection_certificate_number: { type: 'longtext', cell: 'AF325' },
    extension_confirmation_doc: { type: 'check', cells: { '有': 'BD326', '無': 'BI326' } },
    extension_inspection_doc: { type: 'check', cells: { '有': 'BD327', '無': 'BI327' } },
    inspection_report_doc: { type: 'check', cells: { '有': 'BD328', '無': 'BI328' } },
    existing_performance_doc: { type: 'check', cells: { '有': 'BD330', '無': 'BI330' } },
    periodic_report_doc: { type: 'check', cells: { '有': 'BD332', '無': 'BI332' } },
    seismic_diagnosis_doc: { type: 'check', cells: { '有': 'BD334', '無': 'BI334' } },
    seismic_new_standard: { type: 'check', cells: { '有': 'BD336', '無': 'BI336' } },
    seismic_grade: { type: 'check', cells: { '1以上': 'BD337', '0': 'BD338' } },
    built_before_1981: { type: 'check', cells: { '該当する': 'B339', '該当しない': 'B340' } },
    defect_insurance_doc: { type: 'check', cells: { '有': 'BD339', '無': 'BI339' } },
    seismic_certificate_doc: { type: 'check', cells: { '有': 'BD340', '無': 'BI340' } },
    other_document: { type: 'check', cells: { '有': 'BD341', '無': 'BI341' } },
    other_document_name: { type: 'longtext', cell: 'T341' },
    documents_inquiry: { type: 'designation_checks', cells: { '売主': 'B343', '管理組合': 'B344', '管理業者': 'J344' } },
    documents_inquiry_manager: { type: 'longtext', cell: 'R344' },
    documents_note: { type: 'longtext', cell: 'H345' },
  },
  // 13 飲用水・ガス・電気の供給施設及び排水施設の整備状況（マンション専用）
  // 「直ちに利用可能な施設」は「水道(公営)」のように括弧を含む選択肢なので、括弧を削らない longtext にする
  utilities_mansion: {
    water_supply: { type: 'longtext', cell: 'L354' },
    water_burden: { type: 'text', cell: 'AF355' },
    water_burden_amount: { type: 'text', cell: 'AK355', strip: '円' },
    water_note: { type: 'longtext', cell: 'AV354' },
    gas_supply: { type: 'longtext', cell: 'L357' },
    gas_name: { type: 'text', cell: 'O359', strip: 'ガス' },
    gas_burden: { type: 'text', cell: 'AF358' },
    gas_burden_amount: { type: 'text', cell: 'AK358', strip: '円' },
    gas_note: { type: 'longtext', cell: 'AV357' },
    gas_third_party_pipe: { type: 'check', cells: { '有': 'L360' } },
    gas_third_party_detail: { type: 'longtext', cell: 'Q361' },
    electricity_supply: { type: 'check', cells: { '有': 'L362', '無': 'L369' } },
    electricity_retailer: { type: 'longtext', cell: 'O364' },
    electricity_retailer_address: { type: 'longtext', cell: 'O365' },
    electricity_retailer_phone: { type: 'longtext', cell: 'O366' },
    electricity_retailer_change: { type: 'check', cells: { '可': 'Q368', '不可': 'W368' } },
    electricity_burden: { type: 'text', cell: 'AF366' },
    electricity_burden_amount: { type: 'text', cell: 'AK366', strip: '円' },
    electricity_note: { type: 'longtext', cell: 'AV362' },
    drainage_supply: { type: 'longtext', cell: 'L370' },
    drainage_burden: { type: 'text', cell: 'AF371' },
    drainage_burden_amount: { type: 'text', cell: 'AK371', strip: '円' },
    drainage_note: { type: 'longtext', cell: 'AV370' },
    utilities_note: { type: 'longtext', cell: 'F373' },
  },
}

export const EXCEL_MAPS = {
  '土地': EXCEL_MAP,
  '戸建': EXCEL_MAP_HOUSE,
  'マンション': EXCEL_MAP_MANSION,
}

function hasType(table, propertyType) {
  return typeof propertyType === 'string' && Object.prototype.hasOwnProperty.call(table, propertyType)
}

/**
 * 物件種別に応じたシート名を返す。未指定・未知の種別は土地のシート名。
 */
export function resolveSheetName(propertyType) {
  return hasType(SHEET_NAMES, propertyType) ? SHEET_NAMES[propertyType] : SHEET_NAMES[DEFAULT_PROPERTY_TYPE]
}

// 記入欄に入ってはいけない説明文の語。含まれていたら書き込まない。
const NOTE_LIKE_WORDS = [
  '記載なし',
  '判定不可',
  '要確認',
  '確認が必要',
  '不明',
  '未確認',
  '添付なし',
  '推定',
  '要調査',
  '確認できません',
  '確認できない',
  '確認不可',
  '確認してください',
  '添付されていない',
  '添付がない',
  '読み取れず',
  '読み取れない',
]

// 末尾に付きやすい単位。括弧処理のあとに落とす。
const UNIT_TOKENS = ['㎡', 'm2', '%', '％', 'm', 'ｍ']

function containsNoteLikeWord(text) {
  for (const w of NOTE_LIKE_WORDS) {
    if (text.indexOf(w) !== -1) return true
  }
  return false
}

// 全角・半角の丸括弧より前だけを採用する（'60（用途地域図に明記）' → '60'）
function stripParenthetical(text) {
  let cut = text.length
  for (const open of ['(', '（']) {
    const i = text.indexOf(open)
    if (i !== -1 && i < cut) cut = i
  }
  return text.slice(0, cut)
}

function stripUnits(text, strip) {
  let out = text
  if (strip) out = out.split(strip).join('')
  for (const u of UNIT_TOKENS) {
    out = out.split(u).join('')
  }
  return out
}

// 参考重説から写した値の目印。AIが値の頭に付けてしまったときは、転記の前に取り除く
const REFERENCE_PREFIX = '【参考重説より】'

// 文字列の先頭（前の空白は除く）にある目印と、その直後の空白を取り除く。取り除いて空になったら null（値なし）。
// 先頭以外にある目印や、文字列以外の値はそのまま返す。
function stripReferencePrefix(v) {
  if (typeof v !== 'string') return v
  const trimmed = v.replace(/^\s+/, '')
  if (trimmed.indexOf(REFERENCE_PREFIX) !== 0) return v
  const rest = trimmed.slice(REFERENCE_PREFIX.length).replace(/^\s+/, '')
  return rest === '' ? null : rest
}

// 値は自由テキスト（文字列）か、選択肢フィールドの { value, note } のどちらか
// どちらの場合も、値の頭の「【参考重説より】」は取り除いてから返す（note は転記に使わないので触らない）
function extractValue(raw) {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'object') {
    const v = raw.value
    return v === null || v === undefined ? null : stripReferencePrefix(v)
  }
  return stripReferencePrefix(raw)
}

// 数値の桁区切りのカンマ（半角・全角）を取り除く（例: 10,766.74 → 10766.74、1,234,567 → 1234567）。
// 数字に挟まれ、後ろがちょうど3桁の数字（その後に数字が続かない）のカンマだけを取り除く。
// 小数部の後ろのカンマ（例: 52.17,480）は桁区切りではないので残す。それ以外のカンマ（例: 52.17,48.03）も残す。
function stripThousandsSeparators(text) {
  return String(text).replace(/(?<!\.\d*)(\d)[,，](?=\d{3}(?!\d))/g, '$1')
}

// 面積の欄だけに使う。登記簿の「５７：４０」（＝57.40㎡）のように「：」「:」を小数点に使った値を「57.40」にする。
// 値が「数字＋：または:＋数字」だけでできているときに限り、全角数字を半角にし、「：」「:」を「.」にする。
// それ以外の値（「57.40」「57」「約57」「34万5987分の6375」など）は何も変えずに返す
function normalizeAreaColon(text) {
  const t = String(text)
  if (!/^[0-9０-９]+[：:][0-9０-９]+$/.test(t)) return t
  return t
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/[：:]/, '.')
}

// 1つの値に、テキスト転記と同じ安全網を順にかける。書けない値なら null。
function cleanPiece(text, strip, keepParen) {
  let out = String(text).trim()
  if (out === '') return null
  if (containsNoteLikeWord(out)) return null
  if (!keepParen) out = stripParenthetical(out).trim()
  if (out === '') return null
  out = stripUnits(out, strip).trim()
  if (out === '') return null
  return out
}

// 値を「、」「，」で筆ごとに分ける。値なしは []、1つでも書けない要素があれば項目ごと null。
function splitPieces(raw, strip, keepParen) {
  const value = extractValue(raw)
  if (value === null || value === undefined || value === '') return []
  const parts = String(value)
    .split(/[、，]/)
    .filter((p) => p.trim() !== '')
  const pieces = []
  for (const p of parts) {
    const cleaned = cleanPiece(p, strip, keepParen)
    if (cleaned === null) return null
    pieces.push(cleaned)
  }
  return pieces
}

// 土地の表示（複数筆）を筆ごとの行に書く。筆数と値の数が合わない項目は推測で書かない。
function resolveParcelWrites(section, def, writes, skipped, category) {
  const sec = section && typeof section === 'object' ? section : {}
  const lots = splitPieces(sec.lot_number, null)
  const n = Array.isArray(lots) && lots.length >= 1 ? lots.length : 1
  const rowCount = Math.min(n, def.rows.length)
  let areaValues = null

  for (const field of Object.keys(def.cols)) {
    const keepParen = Array.isArray(def.keepParenthetical) && def.keepParenthetical.indexOf(field) !== -1
    const splitResult = splitPieces(sec[field], def.strip && def.strip[field] ? def.strip[field] : null, keepParen)
    // 地積は面積なので、「５７：４０」の形だけ「57.40」にそろえる（ほかの列は今までどおり）
    const pieces = field === 'registered_area' && Array.isArray(splitResult) ? splitResult.map(normalizeAreaColon) : splitResult
    if (pieces === null) {
      skipped.push({ category: category, field: field, reason: 'looks_like_note' })
      continue
    }
    if (pieces.length === 0) {
      skipped.push({ category: category, field: field, reason: 'no_value' })
      continue
    }

    let values = null
    if (pieces.length === n) {
      values = pieces
    } else if (pieces.length === 1 && field !== 'registered_area') {
      values = []
      for (let i = 0; i < n; i++) values.push(pieces[0])
    } else {
      skipped.push({ category: category, field: field, reason: 'parcel_count_mismatch' })
      continue
    }

    for (let i = 0; i < rowCount; i++) {
      writes.push({ cell: def.cols[field] + def.rows[i], value: values[i] })
    }
    if (field === 'registered_area') areaValues = values
  }

  // 1筆のときは合計欄に触れない。
  // writeTotalsForSingle の書式は、地番が1筆分読めたときに限り1筆でも書く（地番が無いときは書かない）
  const singleWithLot = def.writeTotalsForSingle === true && Array.isArray(lots) && lots.length === 1
  if (n >= 2 || singleWithLot) {
    if (def.totalCount) {
      writes.push({ cell: def.totalCount, value: String(n) })
    }
    if (def.extraCount && n > def.rows.length) {
      writes.push({ cell: def.extraCount, value: String(n - def.rows.length) })
    }
    if (
      def.totalArea &&
      Array.isArray(areaValues) &&
      areaValues.length === n &&
      areaValues.every((v) => /^\d+(\.\d+)?$/.test(stripThousandsSeparators(v)))
    ) {
      // 各筆の欄の文字はそのまま。合計だけ桁区切りを取り除いた数値で足す
      let sum = 0
      for (const v of areaValues) sum = sum + Number(stripThousandsSeparators(v))
      writes.push({ cell: def.totalArea, value: (Math.round(sum * 100) / 100).toFixed(2) })
    }
  }
}

// 条番号を1つ取り出す。全角数字は半角にし、最初の数字の並びだけを採用する。取り出せなければ null。
function toArticleNumber(text) {
  const t = String(text).trim()
  if (t === '') return null
  if (containsNoteLikeWord(t)) return null
  const half = t.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
  const m = half.match(/(\d+)/)
  return m ? m[1] : null
}

// 条番号1つ：数字の欄と、その行のチェック欄に書く
function resolveArticleWrite(section, def, writes, skipped, category, field) {
  const raw = section && typeof section === 'object' ? section[field] : null
  const value = extractValue(raw)
  if (value === null || value === undefined || value === '') {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  const num = toArticleNumber(value)
  if (num === null) {
    skipped.push({ category: category, field: field, reason: 'looks_like_note' })
    return
  }
  writes.push({ cell: def.cell, value: num })
  writes.push({ cell: def.check, value: CHECK_MARK })
}

// 条番号が複数：「、」「，」で分け、1つでも数字にできなければ項目ごと書かない
function resolveArticlesWrite(section, def, writes, skipped, category, field) {
  const raw = section && typeof section === 'object' ? section[field] : null
  const value = extractValue(raw)
  if (value === null || value === undefined || value === '') {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  const parts = String(value)
    .split(/[、，]/)
    .filter((p) => p.trim() !== '')
  const nums = []
  for (const p of parts) {
    const num = toArticleNumber(p)
    if (num === null) {
      skipped.push({ category: category, field: field, reason: 'looks_like_note' })
      return
    }
    nums.push(num)
  }
  if (nums.length === 0) {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  const count = Math.min(nums.length, def.cells.length)
  for (let i = 0; i < count; i++) {
    writes.push({ cell: def.cells[i], value: nums[i] })
  }
}

// 登記の語の一覧から、該当欄・有無欄・その他欄に☑を付ける。
// 語は「、」「，」「,」で区切る。「抵当権設定」→「抵当権」、「差押」→「差押登記」のように読み替えて照合する。
function resolveRightsWrite(section, def, writes, skipped, category, field) {
  const raw = section && typeof section === 'object' ? section[field] : null
  const value = extractValue(raw)
  if (value === null || value === undefined || String(value).trim() === '') {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  const text = String(value).trim()
  // 「なし」ちょうど、または「なし（…）」「なし(…)」は記録なしとして扱う
  if (text === 'なし' || text.startsWith('なし（') || text.startsWith('なし(')) {
    writes.push({ cell: def.none, value: CHECK_MARK })
    return
  }
  if (containsNoteLikeWord(text)) {
    skipped.push({ category: category, field: field, reason: 'looks_like_note' })
    return
  }
  const words = text
    .split(/[、，,]/)
    .map((w) => w.trim())
    .filter((w) => w !== '')
  if (words.length === 0) {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  const others = []
  for (const w of words) {
    let cell = def.items[w]
    if (!cell && w.endsWith('設定')) cell = def.items[w.slice(0, w.length - 2)]
    if (!cell) cell = def.items[w + '登記']
    if (cell) {
      writes.push({ cell: cell, value: CHECK_MARK })
    } else {
      others.push(w)
    }
  }
  writes.push({ cell: def.has, value: CHECK_MARK })
  if (others.length > 0) {
    if (def.other) {
      writes.push({ cell: def.other.check, value: CHECK_MARK })
      writes.push({ cell: def.other.text, value: others.join('、') })
    } else {
      skipped.push({ category: category, field: field, reason: 'invalid_option' })
    }
  }
}

// 長い文章はそのまま書く（括弧・単位を削らない）
function resolveLongtextWrite(section, def, writes, skipped, category, field) {
  const raw = section && typeof section === 'object' ? section[field] : null
  const value = extractValue(raw)
  const text = value === null || value === undefined ? '' : String(value).trim()
  if (text === '') {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  if (containsNoteLikeWord(text)) {
    skipped.push({ category: category, field: field, reason: 'looks_like_note' })
    return
  }
  writes.push({ cell: def.cell, value: text })
}

// 表の1行を、全角の「／」で区切った値から、def.cells の同じ順番のセルに分けて書く（括弧・単位を削らない longtext と同じ扱い）。
// 区切った数が def.cells の数と違えば、その行は何も書かない（row_format）。
// def.cells の要素が null の位置は、様式に印刷済みなどで書かない部分（値の部分は読み飛ばす）。
// 空の部分・「—」「-」だけの部分・説明文らしい部分は、その部分だけ書かない（ほかの部分は書く）
function resolveRowSplitWrite(section, def, writes, skipped, category, field) {
  const raw = section && typeof section === 'object' ? section[field] : null
  const value = extractValue(raw)
  const text = value === null || value === undefined ? '' : String(value).trim()
  if (text === '') {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  const parts = text.split('／').map(p => p.replace(/^[\s　]+|[\s　]+$/g, ''))
  if (parts.length !== def.cells.length) {
    skipped.push({ category: category, field: field, reason: 'row_format' })
    return
  }
  let written = 0
  for (let i = 0; i < parts.length; i++) {
    const cell = def.cells[i]
    const part = parts[i]
    if (!cell) continue
    if (part === '' || part === '—' || part === '-') continue
    if (containsNoteLikeWord(part)) {
      skipped.push({ category: category, field: field, reason: 'looks_like_note', part: i })
      continue
    }
    writes.push({ cell: cell, value: part })
    written = written + 1
  }
  if (written === 0) {
    skipped.push({ category: category, field: field, reason: 'no_value' })
  }
}

// check 型の値を、定義の aliases で選択肢の値に読み替える。aliases がない定義は値をそのまま返す（今までと同じ）。
// aliases があるときは、前後の空白（全角を含む）を除いてから、選択肢そのもの → 完全一致 → 前方一致の順に照らし合わせる
function resolveCheckAlias(def, value) {
  if (!def.aliases) return value
  const text = String(value).replace(/^[\s　]+|[\s　]+$/g, '')
  if (hasType(def.cells, text)) return text
  const exact = def.aliases.exact || {}
  if (hasType(exact, text)) return exact[text]
  const prefix = def.aliases.prefix || {}
  for (const key of Object.keys(prefix)) {
    if (text.indexOf(key) === 0) return prefix[key]
  }
  return value
}

// 値があれば def.check の□に☑を付け、def.cell に内容を書く（括弧・単位を削らない longtext と同じ扱い）。
// 値がない・説明文らしい値のときは、☑も内容もどちらも書かない
function resolveCheckTextWrite(section, def, writes, skipped, category, field) {
  const raw = section && typeof section === 'object' ? section[field] : null
  const value = extractValue(raw)
  const text = value === null || value === undefined ? '' : String(value).trim()
  if (text === '') {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  if (containsNoteLikeWord(text)) {
    skipped.push({ category: category, field: field, reason: 'looks_like_note' })
    return
  }
  // def.strip があるときだけ、その文字を取り除く（例：敷地面積の「㎡」）。strip を持たない定義は今までと同じ
  const stripped = def.strip ? text.split(def.strip).join('').trim() : text
  // 面積の欄（strip が「㎡」）だけ、「５７：４０」の形を「57.40」にそろえる
  const written = def.strip === '㎡' ? normalizeAreaColon(stripped) : stripped
  if (written === '') {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  writes.push({ cell: def.check, value: CHECK_MARK })
  writes.push({ cell: def.cell, value: written })
}

// 区域名の一覧：値を「、」「，」で区切る（前後の空白を除き、空のものは捨てる）。
// 1つ目は def.check の□に☑を付けて def.cell に書き、2つ目以降は「☑区域名」を全角空白でつないで def.rest_cell に書く。
// 2つ目がなければ rest_cell には書かない。値がない・説明文らしい値のときは、☑も文字も書かない
function resolveCheckListWrite(section, def, writes, skipped, category, field) {
  const raw = section && typeof section === 'object' ? section[field] : null
  const value = extractValue(raw)
  const text = value === null || value === undefined ? '' : String(value).trim()
  if (text === '') {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  if (containsNoteLikeWord(text)) {
    skipped.push({ category: category, field: field, reason: 'looks_like_note' })
    return
  }
  const names = text.split(/[、，]/).map((n) => n.trim()).filter((n) => n !== '')
  if (names.length === 0) {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  writes.push({ cell: def.check, value: CHECK_MARK })
  writes.push({ cell: def.cell, value: names[0] })
  if (names.length >= 2) {
    writes.push({ cell: def.rest_cell, value: names.slice(1).map((n) => CHECK_MARK + n).join('　') })
  }
}

// 添付書類：値を「、」「，」「,」で分け、preset の names に当たる書類はその□に☑を付ける。
// 当たらない書類は extra の行に上から順に、書類名を書いて☑を付ける。行が足りない分は skipped。
// 同じ書類名が2回出ても1回だけ書き、別名で同じ□に当たる場合も☑は1回だけにする。
function resolveAttachmentsWrite(section, def, writes, skipped, category, field) {
  const raw = section && typeof section === 'object' ? section[field] : null
  const value = extractValue(raw)
  const text = value === null || value === undefined ? '' : String(value).trim()
  const names = text.split(/[、，,]/).map((n) => n.trim()).filter((n) => n !== '')
  if (names.length === 0) {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  const seenNames = []
  const checkedCells = []
  let extraIndex = 0
  for (const name of names) {
    if (seenNames.indexOf(name) !== -1) continue
    seenNames.push(name)
    const hit = (def.preset || []).find((p) => p.names.indexOf(name) !== -1)
    if (hit) {
      if (checkedCells.indexOf(hit.check) === -1) {
        checkedCells.push(hit.check)
        writes.push({ cell: hit.check, value: CHECK_MARK })
      }
      continue
    }
    const row = (def.extra || [])[extraIndex]
    if (!row) {
      skipped.push({ category: category, field: field, reason: 'too_many_attachments', value: name })
      continue
    }
    extraIndex = extraIndex + 1
    writes.push({ cell: row.cell, value: name })
    writes.push({ cell: row.check, value: CHECK_MARK })
  }
}

// 文例などの文章：前後の空白だけを取り、それ以外は一切変えずに書く（説明文チェック・括弧・単位の削除をしない）
function resolvePlaintextWrite(section, def, writes, skipped, category, field) {
  const raw = section && typeof section === 'object' ? section[field] : null
  const value = extractValue(raw)
  const text = value === null || value === undefined ? '' : String(value).trim()
  if (text === '') {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  writes.push({ cell: def.cell, value: text })
}

// 登記の詳細欄：1件なら全文をそのまま書く。2件以上なら1件目だけを書いて「外N件」を付け、
// 「詳細は別添の登記事項証明書等参照」の□（refCheck）に☑を付ける。
// 1件の始まりは「原因」で始まる行とする。
function resolveRightsDetailWrite(section, def, writes, skipped, category, field) {
  const raw = section && typeof section === 'object' ? section[field] : null
  const value = extractValue(raw)
  const text = value === null || value === undefined ? '' : String(value).trim()
  if (text === '') {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  if (containsNoteLikeWord(text)) {
    skipped.push({ category: category, field: field, reason: 'looks_like_note' })
    return
  }
  const lines = text.split(/\r?\n/)
  const starts = []
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim().startsWith('原因')) starts.push(i)
  }
  if (starts.length <= 1) {
    writes.push({ cell: def.cell, value: text })
    return
  }
  const first = lines.slice(0, starts[1]).join('\n').trim()
  writes.push({ cell: def.cell, value: first + '\n外' + (starts.length - 1) + '件' })
  // 同じ書式の複数の詳細欄が同じ□を指すため、すでに☑を書いていれば重ねない
  const already = writes.some((w) => w.cell === def.refCheck && w.value === CHECK_MARK)
  if (def.refCheck && !already) {
    writes.push({ cell: def.refCheck, value: CHECK_MARK })
  }
}

// YYYY-MM-DD を令和の年・月・日に分けて書く。令和より前や読めない値は書かない。
function resolveReiwaDateWrite(section, def, writes, skipped, category, field) {
  const raw = section && typeof section === 'object' ? section[field] : null
  const value = extractValue(raw)
  if (value === null || value === undefined || String(value).trim() === '') {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  const half = String(value).trim().replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
  const m = half.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (!m) {
    skipped.push({ category: category, field: field, reason: 'invalid_date' })
    return
  }
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const date = new Date(y, mo - 1, d)
  const valid = date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d
  const afterReiwa = y > 2019 || (y === 2019 && (mo > 4 || (mo === 4 && d > 30)))
  if (!valid || !afterReiwa) {
    skipped.push({ category: category, field: field, reason: 'invalid_date' })
    return
  }
  writes.push({ cell: def.year, value: String(y - 2018) })
  writes.push({ cell: def.month, value: String(mo) })
  writes.push({ cell: def.day, value: String(d) })
}

// 階別の床面積：「、」区切りの数値を1階から順に各階の欄へ、合計を計の欄へ書く
function resolveFloorsWrite(section, def, writes, skipped, category, field) {
  const raw = section && typeof section === 'object' ? section[field] : null
  const value = extractValue(raw)
  if (value === null || value === undefined || String(value).trim() === '') {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  const parts = stripThousandsSeparators(String(value))
    .split(/[、，,]/)
    .map((p) => p.split('㎡').join('').trim())
    .filter((p) => p !== '')
  if (parts.length === 0) {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  for (const p of parts) {
    if (!/^\d+(\.\d+)?$/.test(p)) {
      skipped.push({ category: category, field: field, reason: 'invalid_number' })
      return
    }
  }
  if (parts.length > def.cells.length) {
    skipped.push({ category: category, field: field, reason: 'too_many_floors' })
    return
  }
  let sum = 0
  for (let i = 0; i < parts.length; i++) {
    writes.push({ cell: def.cells[i], value: parts[i] })
    sum = sum + Number(parts[i])
  }
  writes.push({ cell: def.total, value: (Math.round(sum * 100) / 100).toFixed(2) })
}

// 和暦の日付（例: 平成5年3月10日）を元号・年・月・日の欄に分けて書く
function resolveWarekiDateWrite(section, def, writes, skipped, category, field) {
  const raw = section && typeof section === 'object' ? section[field] : null
  const value = extractValue(raw)
  if (value === null || value === undefined || String(value).trim() === '') {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  const half = String(value).trim().replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
  const m = half.match(/(昭和|平成|令和)(元|\d+)年(\d+)月(?:(\d+)日)?/)
  if (!m) {
    skipped.push({ category: category, field: field, reason: 'invalid_date' })
    return
  }
  const era = m[1]
  const y = m[2] === '元' ? 1 : Number(m[2])
  const mo = Number(m[3])
  const d = m[4] ? Number(m[4]) : null
  const maxYear = era === '昭和' ? 64 : era === '平成' ? 31 : 99
  const yearOk = y >= 1 && y <= maxYear
  const monthOk = mo >= 1 && mo <= 12
  const dayOk = d === null || (d >= 1 && d <= 31)
  if (!yearOk || !monthOk || !dayOk) {
    skipped.push({ category: category, field: field, reason: 'invalid_date' })
    return
  }
  writes.push({ cell: def.era, value: era })
  writes.push({ cell: def.year, value: String(y) })
  writes.push({ cell: def.month, value: String(mo) })
  if (def.day && d !== null) {
    writes.push({ cell: def.day, value: String(d) })
  }
}

// 面積の合計：「、」区切りの数値をすべて足して小数第2位までで書く（値が1つならその数値）
function resolveSumWrite(section, def, writes, skipped, category, field) {
  const raw = section && typeof section === 'object' ? section[field] : null
  const value = extractValue(raw)
  if (value === null || value === undefined || String(value).trim() === '') {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  // 数値の書き方をそろえる：全角の数字は半角に、小数点として使われた「：」「:」と全角の「．」は「.」にする
  // （登記簿の「３２８：４２」→ 328.42）。「：」「:」「．」と全角の数字を含まない値は、今までと同じ文字のまま
  const normalized = String(value)
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/[：:．]/g, '.')
  const parts = stripThousandsSeparators(normalized)
    .split(/[、，,]/)
    .map((p) => p.split('㎡').join('').replace(/[\s　]/g, ''))
    .filter((p) => p !== '')
  if (parts.length === 0) {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  let sum = 0
  for (const p of parts) {
    if (!/^\d+(\.\d+)?$/.test(p)) {
      skipped.push({ category: category, field: field, reason: 'invalid_number' })
      return
    }
    sum = sum + Number(p)
  }
  writes.push({ cell: def.cell, value: (Math.round(sum * 100) / 100).toFixed(2) })
}

// 用途地域ごとの道路斜線・隣地斜線・北側斜線の有無（書く文字は様式のプルダウンと同じ「有」「無」）。
// 北側斜線が null の用途地域は、日影規制の有無で変わるため書かない。
const SLOPE_BY_ZONING = {
  '第1種低層住居専用地域': { road: '有', adjacent: '無', north: '有' },
  '第2種低層住居専用地域': { road: '有', adjacent: '無', north: '有' },
  '田園住居地域': { road: '有', adjacent: '無', north: '有' },
  '第1種中高層住居専用地域': { road: '有', adjacent: '有', north: null },
  '第2種中高層住居専用地域': { road: '有', adjacent: '有', north: null },
  '第1種住居地域': { road: '有', adjacent: '有', north: '無' },
  '第2種住居地域': { road: '有', adjacent: '有', north: '無' },
  '準住居地域': { road: '有', adjacent: '有', north: '無' },
  '近隣商業地域': { road: '有', adjacent: '有', north: '無' },
  '商業地域': { road: '有', adjacent: '有', north: '無' },
  '準工業地域': { road: '有', adjacent: '有', north: '無' },
  '工業地域': { road: '有', adjacent: '有', north: '無' },
  '工業専用地域': { road: '有', adjacent: '有', north: '無' },
}

// 同じカテゴリの別の項目（def.source、例: use_district）の値から、斜線制限の有無を決めて書く。
// 値が上の用途地域のどれかと完全に一致したときだけ書く（前後の空白は除く）。それ以外は何も書かない。
// 道路斜線の欄には最初から全角空白が入っているが、☑ ではない文字の書き込みなので上書きされる。
// 用途地域が空のときは skipped に入れない（用途地域そのものの空欄と二重に数えないため）。
// 北側斜線を書かない用途地域（中高層住居専用地域）では、確認が必要なことを skipped で知らせる。
function resolveSlopeByZoningWrite(section, def, writes, skipped, category, field) {
  const raw = section && typeof section === 'object' ? section[def.source] : null
  const value = extractValue(raw)
  const key = value === null || value === undefined ? '' : String(value).trim()
  if (key === '') {
    return
  }
  if (!hasType(SLOPE_BY_ZONING, key)) {
    skipped.push({ category: category, field: field, reason: 'not_applicable' })
    return
  }
  const rule = SLOPE_BY_ZONING[key]
  for (const part of ['road', 'adjacent', 'north']) {
    if (rule[part] && def.cells[part]) {
      writes.push({ cell: def.cells[part], value: rule[part] })
    }
  }
  if (!rule.north) {
    skipped.push({ category: category, field: field, reason: 'north_needs_check' })
  }
}

// 地域地区等の値を「、」「,」「，」「・」で区切り、前後の空白を除いた言葉の配列にする（空のときは空の配列）
function splitDesignationWords(raw) {
  const value = extractValue(raw)
  const text = value === null || value === undefined ? '' : String(value).trim()
  if (text === '') return []
  return text.split(/[、,，・]/).map((w) => w.trim()).filter((w) => w !== '')
}

// 地域地区等：「、」「,」「，」「・」で区切った言葉ごとに、def.cells の言葉と完全に一致したときだけ☑を付ける。
// 部分一致にはしない（「準防火地域」に「防火地域」が含まれるため）。☑は check 型と同じく □ の欄にだけ書かれる。
// 「なし」・空のときは何も書かない。表にない言葉は書かずに、skipped に unknown_word を1件だけ入れる。
function resolveDesignationChecksWrite(section, def, writes, skipped, category, field) {
  const raw = section && typeof section === 'object' ? section[field] : null
  const words = splitDesignationWords(raw)
  if (words.length === 0) {
    return
  }
  let hasUnknown = false
  for (const word of words) {
    if (word === 'なし') continue
    if (!hasType(def.cells, word)) {
      hasUnknown = true
      continue
    }
    const cell = def.cells[word]
    if (!writes.some((w) => w.cell === cell && w.value === CHECK_MARK)) {
      writes.push({ cell: cell, value: CHECK_MARK })
    }
  }
  if (hasUnknown) {
    skipped.push({ category: category, field: field, reason: 'unknown_word' })
  }
}

// 高度地区の種類：値があれば前後の空白を除いてそのまま書く（「15m地区」の m は消さない）。
// 説明文らしい値（「記載なし」など）は書かずに note_like として数える。
// 値がないときは、同じカテゴリの def.source（地域地区等）に「高度地区」が完全一致で含まれるときだけ no_value として数える。
// 種類を書いたときは、地域地区等（def.source）の答えがあってもなくても、地域地区等の「高度地区」の☑の欄（sourceDef.cells の座標）にも☑を書く（すでに☑があれば重ねない）。
function resolveHeightDistrictTextWrite(section, def, writes, skipped, category, field, sourceDef) {
  const raw = section && typeof section === 'object' ? section[field] : null
  const value = extractValue(raw)
  const text = value === null || value === undefined ? '' : String(value).trim()
  if (text === '') {
    const sourceRaw = section && typeof section === 'object' ? section[def.source] : null
    if (splitDesignationWords(sourceRaw).indexOf('高度地区') !== -1) {
      skipped.push({ category: category, field: field, reason: 'no_value' })
    }
    return
  }
  if (containsNoteLikeWord(text)) {
    skipped.push({ category: category, field: field, reason: 'note_like' })
    return
  }
  writes.push({ cell: def.cell, value: text })
  const checkCell = sourceDef && sourceDef.cells ? sourceDef.cells['高度地区'] : null
  if (checkCell && !writes.some((w) => w.cell === checkCell && w.value === CHECK_MARK)) {
    writes.push({ cell: checkCell, value: CHECK_MARK })
  }
}

// 敷地権の登記の有無：チェック欄に☑を付け、見出しの欄に「敷地権」か「敷地利用権」を書く
function resolveSiteRightWrite(section, def, writes, skipped, category, field) {
  const raw = section && typeof section === 'object' ? section[field] : null
  const value = extractValue(raw)
  if (value === null || value === undefined || String(value).trim() === '') {
    skipped.push({ category: category, field: field, reason: 'no_value' })
    return
  }
  const key = String(value).trim()
  if (!hasType(def.cells, key) || !hasType(def.headerText, key)) {
    skipped.push({ category: category, field: field, reason: 'invalid_option' })
    return
  }
  writes.push({ cell: def.cells[key], value: CHECK_MARK })
  for (const cell of def.headers) {
    writes.push({ cell: cell, value: def.headerText[key] })
  }
}

/**
 * ドラフトから、書き込むセルと値の一覧を求める。
 * 選択肢に完全一致しない値では絶対にチェックを付けない（推測で書き込まない）。
 */
export function resolveWrites(draft, propertyType) {
  const map = hasType(EXCEL_MAPS, propertyType) ? EXCEL_MAPS[propertyType] : EXCEL_MAPS[DEFAULT_PROPERTY_TYPE]
  const writes = []
  const skipped = []

  if (!draft || typeof draft !== 'object') {
    return { writes: writes, skipped: skipped }
  }

  for (const category of Object.keys(map)) {
    const fields = map[category]
    const section = draft[category]

    for (const field of Object.keys(fields)) {
      const def = fields[field]
      if (def.type === 'parcels') { resolveParcelWrites(section, def, writes, skipped, category); continue }
      if (def.type === 'article') { resolveArticleWrite(section, def, writes, skipped, category, field); continue }
      if (def.type === 'articles') { resolveArticlesWrite(section, def, writes, skipped, category, field); continue }
      if (def.type === 'rights') { resolveRightsWrite(section, def, writes, skipped, category, field); continue }
      if (def.type === 'attachments') { resolveAttachmentsWrite(section, def, writes, skipped, category, field); continue }
      if (def.type === 'plaintext') { resolvePlaintextWrite(section, def, writes, skipped, category, field); continue }
      if (def.type === 'rights_detail') { resolveRightsDetailWrite(section, def, writes, skipped, category, field); continue }
      if (def.type === 'longtext') { resolveLongtextWrite(section, def, writes, skipped, category, field); continue }
      if (def.type === 'row_split') { resolveRowSplitWrite(section, def, writes, skipped, category, field); continue }
      if (def.type === 'check_text') { resolveCheckTextWrite(section, def, writes, skipped, category, field); continue }
      if (def.type === 'check_list') { resolveCheckListWrite(section, def, writes, skipped, category, field); continue }
      if (def.type === 'reiwa_date') { resolveReiwaDateWrite(section, def, writes, skipped, category, field); continue }
      if (def.type === 'sum') { resolveSumWrite(section, def, writes, skipped, category, field); continue }
      if (def.type === 'slope_by_zoning') { resolveSlopeByZoningWrite(section, def, writes, skipped, category, field); continue }
      if (def.type === 'designation_checks') { resolveDesignationChecksWrite(section, def, writes, skipped, category, field); continue }
      if (def.type === 'height_district_text') { resolveHeightDistrictTextWrite(section, def, writes, skipped, category, field, fields[def.source]); continue }
      if (def.type === 'site_right') { resolveSiteRightWrite(section, def, writes, skipped, category, field); continue }
      if (def.type === 'floors') { resolveFloorsWrite(section, def, writes, skipped, category, field); continue }
      if (def.type === 'wareki_date') { resolveWarekiDateWrite(section, def, writes, skipped, category, field); continue }
      // 「0」を書かない指定の欄（例: 地下階数が0）
      if (def.skipZero) {
        const zeroRaw = section && typeof section === 'object' ? section[field] : null
        const zeroValue = extractValue(zeroRaw)
        if (zeroValue !== null && zeroValue !== undefined && String(zeroValue).trim().replace(/０/g, '0') === '0') {
          skipped.push({ category: category, field: field, reason: 'zero' })
          continue
        }
      }
      const raw = section && typeof section === 'object' ? section[field] : null
      const value = extractValue(raw)

      if (value === null || value === undefined || value === '') {
        skipped.push({ category: category, field: field, reason: 'no_value' })
        continue
      }

      if (def.type === 'check') {
        const cell = def.cells[resolveCheckAlias(def, value)]
        if (!cell) {
          skipped.push({ category: category, field: field, reason: 'invalid_option' })
          continue
        }
        // cells の値が配列のときは、その全部のセルに☑を付ける（配列でない定義は今までと同じ）
        if (Array.isArray(cell)) {
          for (const c of cell) writes.push({ cell: c, value: CHECK_MARK })
          continue
        }
        writes.push({ cell: cell, value: CHECK_MARK })
        continue
      }

      // 記入欄に説明文が入らないようにする最終防衛線
      let text = String(value).trim()

      if (containsNoteLikeWord(text)) {
        skipped.push({ category: category, field: field, reason: 'looks_like_note' })
        continue
      }

      // まず括弧より前を採用し、そのあとで単位を落とす
      text = stripParenthetical(text).trim()
      if (text === '') {
        skipped.push({ category: category, field: field, reason: 'looks_like_note' })
        continue
      }

      text = stripUnits(text, def.strip).trim()
      if (text === '') {
        skipped.push({ category: category, field: field, reason: 'no_value' })
        continue
      }

      // 面積の欄（strip が「㎡」）だけ、「５７：４０」の形を「57.40」にそろえる
      if (def.strip === '㎡') text = normalizeAreaColon(text)

      writes.push({ cell: def.cell, value: text })
    }
  }

  return { writes: writes, skipped: skipped }
}
