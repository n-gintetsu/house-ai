/**
 * 重要事項説明書（全宅連書式・売買）の項目定義。
 * ロジックは持たず、データと JSON スキーマ文字列の組み立てだけを担う。
 * Vite のビルド対象外（api/ から import して使う）。
 */

export const PROPERTY_TYPES = ['土地', '戸建', 'マンション']

const ALL = ['土地', '戸建', 'マンション']

// 接面道路の種類の選択肢（2本目・3本目の接道で使う。1本目の road_type と同じ内容）
const ROAD_TYPE_OPTIONS = [
  { value: 'ア', label: '建築基準法第42条第1項第1号の道路' },
  { value: 'イ', label: '同条第1項第2号の道路' },
  { value: 'ウ', label: '同条第1項第3号の道' },
  { value: 'エ', label: '同条第1項第4号の道路' },
  { value: 'オ', label: '同条第1項第5号の道路（位置指定道路）' },
  { value: 'カ', label: '同条第2項道路' },
  { value: 'キ', label: '建築基準法第42条の道路に該当しない' },
]

// マンションの専用使用権の表（15(4) ①一棟の建物及びその敷地の専用使用権）の各行に共通の説明
const EU_ROW_COMMON_HINT = '管理規約（別表の専用使用権の表など）・重要事項調査報告書から読む。有無は「有」か「無」。使用できる者の範囲は「区分所有者に限る」か「区分所有者に限らない」。使用料の有無は「有」か「無」。使用料の帰属先は「管理組合」など書類のとおり。備考は使用料の額・台数・空き状況など短く（なければ空にして「／」だけ残す）。分からない部分は空にする。この部分について書類に何も書かれていなければ value は null。推測で「無」にしない。区切りは必ず全角の「／」を使い、各部分の中に「／」を入れない'
// ①の印刷済みの行（バルコニー〜ルーフバルコニー）の説明
const EU_ROW_HINT = 'value は「有無／使用できる者の範囲／使用料の有無／使用料の帰属先／備考」の5つを全角の「／」で区切った1行にする（例：有／区分所有者に限る／有／管理組合／月額10,000円）。' + EU_ROW_COMMON_HINT
// ①の名称を書く行（印刷済みの行のどれにも当たらない専用使用部分）の説明
const EU_OTHER_HINT = 'バルコニー・専用駐車場・専用駐輪場・専用庭・専用倉庫・ルーフバルコニーのどれにも当たらない専用使用部分（例：トランクルーム）を1行に1つ書く。value は「名称／有無／使用できる者の範囲／使用料の有無／使用料の帰属先／備考」の6つを全角の「／」で区切った1行にする。なければ null。' + EU_ROW_COMMON_HINT
// ②対象物件に付随する専用使用権の各行の説明
const EU_UNIT_HINT = 'value は「名称／使用部分・面積・期間・料金等／条番号」の3つを全角の「／」で区切った1行にする（例：専用駐車場／No.12・月額10,000円／15）。売買の対象の住戸に付いている専用使用権（バルコニー・駐車場の区画・ルーフバルコニーなど）を1行に1つ書く。使用部分・面積・期間・料金等は短く（例：No.12・月額10,000円）。条番号は数字だけ（例：14）。分からない部分は空にする。なければ null。区切りは全角の「／」'

export const GROUPS = [
  {
    id: 'g1',
    label: '物件表示・権利関係',
    appliesTo: ALL,
    categories: [
      {
        key: 'property_info',
        label: '物件表示',
        appliesTo: ALL,
        fields: [
          { key: 'address', label: '所在', structured: true, hint: '土地の所在（市区町村・町名まで）。地番は含めない。区分所有建物の場合は敷地権の目的である土地の所在。複数筆で所在が異なる場合のみ、地番と同じ順に「、」で区切る。登記簿で下線が引かれた（抹消された）古い表示ではなく、いちばん新しい表示を書く。市町村合併などで表示が変わっている場合は新しい表示を書く（例：『大宮市』ではなく『さいたま市大宮区』）。登記簿のPDFは、外字（例：櫛・髙・﨑）が文字データから抜けたり別の字になったりすることがある。ページの見た目の字と、ほかの書類の同じ名称・氏名・地名の字を確かめ、文字データと見た目が違うときは見た目の字で書き、note の先頭に『要確認：登記簿の文字データでは〇〇』と書く。' },
          { key: 'lot_number', label: '地番', structured: true, hint: '地番のみ（例: 782番1）。所在は含めない。複数筆の場合は登記簿の記載順に全筆を「、」で区切って列挙する（例: 1884番7、1884番8）' },
          {
            key: 'land_category',
            label: '地目',
            hint: '複数筆で地目が異なる場合は value を null にし、note に筆ごとの地目を書く',
            options: [
              '田', '畑', '宅地', '塩田', '鉱泉地', '池沼', '山林', '牧場',
              '原野', '墓地', '境内地', '運河用地', '水道用地', '用悪水路',
              'ため池', '堤', '井溝', '保安林', '公衆用道路', '公園',
              '雑種地', '鉄道用地', '学校用地',
            ],
          },
          { key: 'registered_area', label: '登記簿面積', structured: true, hint: '土地の登記簿上の地積。区分所有建物の場合は敷地権の目的である土地の地積で、専有部分の床面積ではない。複数筆の場合は地番と同じ順に各筆の地積を「、」で区切る（例: 137.85、13.35）。合計は書かない' },
          { key: 'surveyed_area', label: '実測面積', structured: true, hint: '今回の取引のために行った測量の結果（確定測量図・現況測量図など）に記載された実測面積の数値のみ（㎡は付けない）。法務局の地積測量図の地積や登記簿の地積は、実測面積として扱わない。該当する測量図がなければ null。区分所有建物で敷地を実測していない場合も null。「記載なし」などの説明は value に書かず note に書く' },
          { key: 'share', label: '持分', structured: true, hint: '持分のみ（例: 2分の1）。複数筆で持分が異なる場合のみ、地番と同じ順に「、」で区切る' },
          { key: 'parcel_count', label: '筆数' },
          { key: 'survey_map', label: '測量図の有無' },
          { key: 'site_right_registered', label: '敷地権の登記', structured: true, options: ['有', '無'], hint: '区分所有建物のみ。登記簿の専有部分の建物の表示に「敷地権の表示」があれば有、なければ無。土地・土地建物は null' },
          { key: 'site_right_type', label: '敷地権の種類', structured: true, hint: '区分所有建物のみ。各筆の敷地権の種類を、地番と同じ順に「、」で区切る。値は 所有権・借地権（地上権）・借地権（賃借権） のどれか。全筆同じなら1つだけ書いてよい。土地・土地建物は null' },
          { key: 'building_confirmation_area', label: '建築確認対象面積', structured: true, hint: '区分所有建物のみ。台帳記載事項証明書や建築計画概要書などに記載された敷地面積の数値のみ（㎡は付けない）。記載がなければ null' },
          { key: 'regulated_site', label: '規約敷地', structured: true, options: ['有', '無'], hint: '区分所有建物のみ。管理規約に規約敷地の定めがあれば有、なければ無。管理規約が添付されていない場合は null' },
          { key: 'attached_documents', label: '添付された書類', structured: true, hint: '今回アップロードされた書類の種類を、次の名前から選んで「、」で区切って書く：売買契約書（案）、土地登記事項証明書、建物登記事項証明書、区分建物全部事項証明書、公図、地積測量図、建物図面、管理規約、使用細則、重要事項に係る調査報告書、管理組合総会議事録、修繕実施記録、都市計画図、道路台帳図、台帳記載事項証明書、建築計画概要書、ハザードマップ、分譲時パンフレット。これ以外の書類は、その書類の名前をそのまま書く。過去の重要事項説明書は含めない' },
        ],
        requiredDocuments: ['登記事項証明書', '公図', '測量図'],
      },
      {
        key: 'rights',
        label: '権利関係',
        appliesTo: ALL,
        fields: [
          { key: 'owner_address', label: '甲区名義人住所', structured: true, hint: '土地・土地建物の書式では土地の権利部（甲区）の現在の所有者の住所。区分所有建物では専有部分の建物の甲区の所有者の住所。共有の場合は「、」で区切る。登記簿のPDFは、外字（例：櫛・髙・﨑）が文字データから抜けたり別の字になったりすることがある。ページの見た目の字と、ほかの書類の同じ名称・氏名・地名の字を確かめ、文字データと見た目が違うときは見た目の字で書き、note の先頭に『要確認：登記簿の文字データでは〇〇』と書く。' },
          { key: 'owner_name', label: '甲区名義人氏名', structured: true, hint: '上と同じ所有者の氏名。共有の場合は全員を「、」で区切る。登記簿のPDFは、外字（例：櫛・髙・﨑）が文字データから抜けたり別の字になったりすることがある。ページの見た目の字と、ほかの書類の同じ名称・氏名・地名の字を確かめ、文字データと見た目が違うときは見た目の字で書き、note の先頭に『要確認：登記簿の文字データでは〇〇』と書く。' },
          { key: 'ownership_restrictions', label: '所有権に係る権利', structured: true, hint: '権利部（甲区）に記録されている所有権以外の登記を、次の語から選んで「、」で区切って書く：差押登記、仮差押、仮処分、所有権移転仮登記。これ以外の登記は登記の目的をそのまま書く。抹消済みの登記は含めない。所有権の登記しかない場合は「なし」。登記事項証明書が添付されていない場合は null' },
          { key: 'other_rights', label: '所有権以外の権利', structured: true, hint: '権利部（乙区）に記録されている登記を、次の語から選んで「、」で区切って書く：地上権、抵当権、根抵当権、賃借権。これ以外の登記は登記の目的をそのまま書く。抹消済みの登記は含めない。乙区に記録がない場合は「なし」。登記事項証明書が添付されていない場合は null。仮登記（根抵当権設定仮登記など）も、登記があるものとして扱う' },
          { key: 'leasehold', label: '借地権の有無' },
          { key: 'third_party_occupancy', label: '第三者の占有' },
          { key: 'registry_date', label: '登記記録の日付', structured: true, hint: '登記事項証明書の証明日（作成日）。西暦の YYYY-MM-DD 形式（例: 2025-03-10）。複数ある場合は最も新しい日付。添付されていない場合は null' },
          { key: 'ownership_restrictions_detail', label: '所有権にかかる権利の詳細', structured: true, hint: '甲区の所有権以外の登記を、1件ごとに次の項目を1行ずつ改行して書く：「原因 ○年○月○日差押」など登記の目的と原因、「債権者 住所 名称」または「権利者 住所 氏名」。複数ある場合は続けて書く。抹消済みは含めない。なしの場合は null。登記簿のPDFは、外字（例：櫛・髙・﨑）が文字データから抜けたり別の字になったりすることがある。ページの見た目の字と、ほかの書類の同じ名称・氏名・地名の字を確かめ、文字データと見た目が違うときは見た目の字で書き、note の先頭に『要確認：登記簿の文字データでは〇〇』と書く。' },
          { key: 'other_rights_detail', label: '所有権以外の権利の詳細', structured: true, hint: '乙区の登記を、1件ごとに次の項目を1行ずつ改行して書く：「原因 平成28年11月8日設定」「極度額 金500万円」（抵当権は「債権額 金○円」）「債務者 住所 氏名」「根抵当権者 住所 名称」（抵当権は「抵当権者 住所 名称」）。取扱店があれば名称の後に（取扱店 ○○支店）と書く。利息・損害金は書かない。複数ある場合は1件ごとに空行を入れずに続けて書く。抹消済みは含めない。なしの場合は null。登記簿のPDFは、外字（例：櫛・髙・﨑）が文字データから抜けたり別の字になったりすることがある。ページの見た目の字と、ほかの書類の同じ名称・氏名・地名の字を確かめ、文字データと見た目が違うときは見た目の字で書き、note の先頭に『要確認：登記簿の文字データでは〇〇』と書く。' },
          { key: 'building_owner_address', label: '建物の甲区名義人住所', structured: true, hint: '土地建物の書式の場合の、建物の権利部（甲区）の現在の所有者の住所。共有の場合は「、」で区切る。建物の登記事項証明書がない場合、土地のみ・区分所有建物の場合は null。登記簿のPDFは、外字（例：櫛・髙・﨑）が文字データから抜けたり別の字になったりすることがある。ページの見た目の字と、ほかの書類の同じ名称・氏名・地名の字を確かめ、文字データと見た目が違うときは見た目の字で書き、note の先頭に『要確認：登記簿の文字データでは〇〇』と書く。' },
          { key: 'building_owner_name', label: '建物の甲区名義人氏名', structured: true, hint: '上と同じ建物の所有者の氏名。共有の場合は全員を「、」で区切る。条件は上と同じ。登記簿のPDFは、外字（例：櫛・髙・﨑）が文字データから抜けたり別の字になったりすることがある。ページの見た目の字と、ほかの書類の同じ名称・氏名・地名の字を確かめ、文字データと見た目が違うときは見た目の字で書き、note の先頭に『要確認：登記簿の文字データでは〇〇』と書く。' },
          { key: 'building_ownership_restrictions', label: '建物の所有権にかかる権利', structured: true, hint: '建物の権利部（甲区）に記録されている所有権以外の登記を、次の語から選んで「、」で区切って書く：差押登記、仮差押、仮処分、所有権移転仮登記。これ以外の登記は登記の目的をそのまま書く。抹消済みの登記は含めない。所有権の登記しかない場合は「なし」。建物の登記事項証明書が添付されていない場合は null。土地のみ・区分所有建物の場合は null' },
          { key: 'building_ownership_restrictions_detail', label: '建物の所有権にかかる権利の詳細', structured: true, hint: '建物の甲区の所有権以外の登記を、1件ごとに次の項目を1行ずつ改行して書く：「原因 ○年○月○日差押」など登記の目的と原因、「債権者 住所 名称」または「権利者 住所 氏名」。複数ある場合は続けて書く。抹消済みは含めない。なしの場合は null。登記簿のPDFは、外字（例：櫛・髙・﨑）が文字データから抜けたり別の字になったりすることがある。ページの見た目の字と、ほかの書類の同じ名称・氏名・地名の字を確かめ、文字データと見た目が違うときは見た目の字で書き、note の先頭に『要確認：登記簿の文字データでは〇〇』と書く。' },
          { key: 'building_other_rights', label: '建物の所有権以外の権利', structured: true, hint: '建物の権利部（乙区）に記録されている登記を、次の語から選んで「、」で区切って書く：抵当権、根抵当権、賃借権。これ以外は登記の目的をそのまま書く。抹消済みは含めない。記録がない場合は「なし」。建物の登記事項証明書がない場合、土地のみ・区分所有建物の場合は null。仮登記（根抵当権設定仮登記など）も、登記があるものとして扱う' },
          { key: 'building_other_rights_detail', label: '建物の所有権以外の権利の詳細', structured: true, hint: '建物の乙区の登記を、1件ごとに次の項目を1行ずつ改行して書く：「原因 平成28年11月8日設定」「極度額 金500万円」（抵当権は「債権額 金○円」）「債務者 住所 氏名」「根抵当権者 住所 名称」（抵当権は「抵当権者 住所 名称」）。取扱店があれば名称の後に（取扱店 ○○支店）と書く。利息・損害金は書かない。複数ある場合は1件ごとに空行を入れずに続けて書く。抹消済みは含めない。なしの場合は null。登記簿のPDFは、外字（例：櫛・髙・﨑）が文字データから抜けたり別の字になったりすることがある。ページの見た目の字と、ほかの書類の同じ名称・氏名・地名の字を確かめ、文字データと見た目が違うときは見た目の字で書き、note の先頭に『要確認：登記簿の文字データでは〇〇』と書く。' },
        ],
        requiredDocuments: ['登記事項証明書'],
      },
    ],
  },
  {
    id: 'g2',
    label: '法令制限',
    appliesTo: ALL,
    categories: [
      {
        key: 'zoning',
        label: '都市計画法・建築基準法の制限',
        appliesTo: ALL,
        fields: [
          { key: 'area_division', label: '区域区分', options: ['市街化区域', '市街化調整区域', '非線引き区域', '準都市計画区域', '都市計画区域外'] },
          { key: 'development_restriction', label: '開発行為の制限' },
          { key: 'city_planning_restriction', label: '都市計画制限', options: ['有', '無'], hint: '対象地が都市計画道路・都市計画公園などの都市計画施設の区域内、または都市計画事業の事業地内にある場合だけ『有』。用途地域・防火地域・高度地区・地区計画などの指定は含めない。都市計画図で対象地（十字マークの位置など）の都市計画道路・都市計画公園・その他の都市施設・市街地開発事業の欄が『—』や空欄なら『無』。周辺に計画道路があっても、対象地にかかっているか書類から判断できない場合は null' },
          {
            key: 'use_district',
            label: '用途地域',
            options: [
              '第1種低層住居専用地域',
              '第2種低層住居専用地域',
              '第1種中高層住居専用地域',
              '第2種中高層住居専用地域',
              '第1種住居地域',
              '第2種住居地域',
              '準住居地域',
              '田園住居地域',
              '近隣商業地域',
              '商業地域',
              '準工業地域',
              '工業地域',
              '工業専用地域',
              '指定なし',
            ],
          },
          { key: 'district_designations', label: '地域地区等', hint: '都市計画図などの書類で対象地に指定されていると明記されているものだけを、次の言葉から選んで『、』区切りで列挙する：特別用途地区、特定用途制限地域、高層住居誘導地区、高度地区、高度利用地区、防火地域、準防火地域、特定防災街区整備地区、風致地区、地区計画、景観計画区域、立地適正化計画区域。書類に『—』や空欄と書かれているものは含めない。どれにも該当しないことが書類で確認できれば『なし』。都市計画の書類がなければ null。推測で加えない。都市計画図などに『都市機能誘導区域』または『居住誘導区域』（ネットワーク連動型居住誘導区域などを含む）の記載があれば、対象地が区域内か区域外かにかかわらず『立地適正化計画区域』を含める' },
          { key: 'height_district_type', label: '高度地区の種類', hint: '高度地区の種類を書類の表記どおりに書く（例：15m地区、第3種）。『高度地区』という言葉や括弧は付けない。高度地区の指定がなければ null' },
          { key: 'district_zones', label: '地区・街区等' },
          { key: 'building_coverage', label: '建蔽率', structured: true },
          { key: 'floor_area_ratio', label: '容積率', structured: true },
          { key: 'shadow_regulation', label: '日影規制', structured: true, options: ['有', '無'], hint: '書類に書かれていなければ null。推測で決めない' },
          { key: 'absolute_height_limit', label: '絶対高さ制限（第1種・第2種低層住居専用地域又は田園住居地域の場合）', structured: true, options: ['有（10m）', '有（12m）', '該当しない'], hint: '書類に書かれていなければ null。推測で決めない' },
          { key: 'wall_setback', label: '外壁後退距離の制限', structured: true, options: ['1.5m以上', '1m以上', '無'], hint: '外壁後退距離の制限。書類で制限がないと書かれていれば「無」。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'min_site_area', label: '敷地面積の最低限度', structured: true, hint: '敷地面積の最低限度。数字だけ（「㎡」は付けない）。書類で制限がないと書かれていれば「無」。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'ordinance_zones', label: '条例・その他の制限の区域', structured: true, hint: '次の言葉から、対象地が当てはまるものだけを「、」区切りで書く：災害危険区域、地区計画、建築協定区域、風致地区。書類に書かれていなければ null。推測で決めない' },
          { key: 'ordinance_other', label: 'その他の制限の名前', structured: true, hint: '災害危険区域・地区計画・建築協定区域・風致地区のどれにも当たらない、条例・その他の制限の区域名を、書類の表記どおりに全部「、」区切りで書く（例：不燃化推進条例第5条第1項による不燃化推進地域、宅地造成等工事規制区域（横浜市全域））。区域名の中に「、」は入れない。なければ null。書類に書かれていなければ null。推測で決めない' },
          { key: 'ordinance_detail', label: '条例・その他の制限の内容', structured: true, hint: '⑨の制限について説明が必要な内容を短く書く。なければ null。書類に書かれていなければ null。推測で決めない' },
        ],
        requiredDocuments: ['都市計画情報', '建築指導課の証明'],
      },
      {
        key: 'other_laws',
        label: 'その他法令に基づく制限',
        appliesTo: ALL,
        fields: [
          { key: 'law_names', label: '該当する法令名', structured: true, hint: '書類で対象地に制限があるとされている法令だけを、次の名前からこの表記のまま選んで「、」区切りで書く：古都保存法、都市緑地法、生産緑地法、特定空港周辺特別措置法、景観法、大都市地域における住宅及び住宅地の供給の促進に関する特別措置法、地方拠点都市地域の整備及び産業業務施設の再配置の促進に関する法律、被災市街地復興特別措置法、新住宅市街地開発法、新都市基盤整備法、旧市街地改造法、首都圏の近郊整備地帯及び都市開発区域の整備に関する法律、近畿圏の近郊整備区域及び都市開発区域の整備及び開発に関する法律、流通業務市街地整備法、都市再開発法、沿道整備法、集落地域整備法、密集市街地における防災街区の整備の促進に関する法律、地域における歴史的風致の維持及び向上に関する法律、港湾法、住宅地区改良法、公有地拡大推進法、農地法、宅地造成及び特定盛土等規制法、マンションの再生等の円滑化に関する法律、長期優良住宅の普及の促進に関する法律、都市公園法、自然公園法、首都圏近郊緑地保全法、近畿圏の保全区域の整備に関する法律、都市の低炭素化の促進に関する法律、地域における生物の多様性の増進のための活動の促進等に関する法律、水防法、下水道法、河川法、特定都市河川浸水被害対策法、海岸法、津波防災地域づくりに関する法律、砂防法、地すべり等防止法、急傾斜地法、森林法、森林経営管理法、道路法、踏切道改良促進法、全国新幹線鉄道整備法、土地収用法、文化財保護法、航空法、国土利用計画法、原子炉等規制法、廃棄物の処理及び清掃に関する法律、土壌汚染対策法、都市再生特別措置法、地域再生法、バリアフリー法、災害対策基本法、東日本大震災復興特別区域法、大規模災害からの復興に関する法律、重要土地等調査法。書類に書かれていなければ null。推測で加えない' },
          { key: 'law_restriction_details', label: '制限の内容', structured: true, hint: '該当する法令ごとの制限の内容を、「法令名：内容」の形で「／」で区切って1行で短く書く。なければ null' },
          { key: 'law_note', label: 'その他法令の備考', structured: true, hint: '特に説明が必要なことがあれば短く書く。なければ null' },
          { key: 'land_readjustment', label: '土地区画整理法' },
        ],
        requiredDocuments: ['都市計画情報', '各法令所管課の証明'],
      },
    ],
  },
  {
    id: 'g3',
    label: '接道・災害・インフラ',
    appliesTo: ALL,
    categories: [
      {
        key: 'road_access',
        label: '接道・私道負担',
        appliesTo: ['土地', '戸建', 'マンション'],
        fields: [
          { key: 'frontage_obligation', label: '接道義務' },
          { key: 'road_direction', label: '接道方向', hint: '1本目（主な接道）だけを書く。接道が2本以上あるときは、2本目・3本目は road2_・road3_ の項目に書き、ここには入れない。方角だけ（例：南西）。「側」は付けない' },
          { key: 'road_ownership', label: '公私道の別', options: ['公道', '私道'], hint: '1本目（主な接道）だけを書く。接道が2本以上あるときは、2本目・3本目は road2_・road3_ の項目に書き、ここには入れない。' },
          {
            key: 'road_type',
            label: '接面道路の種類',
            hint: '1本目（主な接道）だけを書く。接道が2本以上あるときは、2本目・3本目は road2_・road3_ の項目に書き、ここには入れない。市道・県道・国道として認定されていて、幅員が4m以上と資料から分かれば『ア』（道路法の道路）。幅員が分からなければ null',
            options: [
              { value: 'ア', label: '建築基準法第42条第1項第1号の道路' },
              { value: 'イ', label: '同条第1項第2号の道路' },
              { value: 'ウ', label: '同条第1項第3号の道' },
              { value: 'エ', label: '同条第1項第4号の道路' },
              { value: 'オ', label: '同条第1項第5号の道路（位置指定道路）' },
              { value: 'カ', label: '同条第2項道路' },
              { value: 'キ', label: '建築基準法第42条の道路に該当しない' },
            ],
          },
          { key: 'road_width', label: '幅員', structured: true, hint: '1本目（主な接道）だけを書く。接道が2本以上あるときは、2本目・3本目は road2_・road3_ の項目に書き、ここには入れない。書類の書き方のまま書く（例：約4.0、6以上）。「m」だけ付けない' },
          { key: 'frontage_length', label: '接道長さ', structured: true, hint: '1本目（主な接道）だけを書く。接道が2本以上あるときは、2本目・3本目は road2_・road3_ の項目に書き、ここには入れない。書類の書き方のまま書く（例：約4.0、6以上）。「m」だけ付けない' },
          { key: 'road2_direction', label: '2本目の接道方向', structured: true, hint: '2本目の接道。その道路がなければ null。推測で書かない。方角だけ（例：南西）。「側」は付けない' },
          { key: 'road2_ownership', label: '2本目の公私道の別', structured: true, options: ['公道', '私道'], hint: '2本目の接道。その道路がなければ null。推測で書かない。' },
          { key: 'road2_type', label: '2本目の接面道路の種類', structured: true, options: ROAD_TYPE_OPTIONS, hint: '2本目の接道。その道路がなければ null。推測で書かない。市道・県道・国道として認定されていて、幅員が4m以上と資料から分かれば『ア』（道路法の道路）。幅員が分からなければ null' },
          { key: 'road2_width', label: '2本目の幅員', structured: true, hint: '2本目の接道。その道路がなければ null。推測で書かない。書類の書き方のまま書く（例：約4.0、6以上）。「m」だけ付けない' },
          { key: 'road2_length', label: '2本目の接道長さ', structured: true, hint: '2本目の接道。その道路がなければ null。推測で書かない。書類の書き方のまま書く（例：約4.0、6以上）。「m」だけ付けない' },
          { key: 'road3_direction', label: '3本目の接道方向', structured: true, hint: '3本目の接道。その道路がなければ null。推測で書かない。方角だけ（例：南西）。「側」は付けない' },
          { key: 'road3_ownership', label: '3本目の公私道の別', structured: true, options: ['公道', '私道'], hint: '3本目の接道。その道路がなければ null。推測で書かない。' },
          { key: 'road3_type', label: '3本目の接面道路の種類', structured: true, options: ROAD_TYPE_OPTIONS, hint: '3本目の接道。その道路がなければ null。推測で書かない。市道・県道・国道として認定されていて、幅員が4m以上と資料から分かれば『ア』（道路法の道路）。幅員が分からなければ null' },
          { key: 'road3_width', label: '3本目の幅員', structured: true, hint: '3本目の接道。その道路がなければ null。推測で書かない。書類の書き方のまま書く（例：約4.0、6以上）。「m」だけ付けない' },
          { key: 'road3_length', label: '3本目の接道長さ', structured: true, hint: '3本目の接道。その道路がなければ null。推測で書かない。書類の書き方のまま書く（例：約4.0、6以上）。「m」だけ付けない' },
          { key: 'setback', label: 'セットバック' },
          { key: 'private_road_burden', label: '私道負担の有無', options: ['有', '無'], hint: '接している道路がすべて公道（道路台帳・認定路線図などで分かる）で、土地の登記簿に私道の持分がなければ『無』' },
          { key: 'private_road_area', label: '私道負担面積' },
          { key: 'private_road_share_denominator', label: '私道の共有持分（分母）', structured: true, hint: '私道の共有持分の分母（例：3分の1 なら 3）。数字だけ。書類に書かれていなければ null' },
          { key: 'private_road_share_numerator', label: '私道の共有持分（分子）', structured: true, hint: '私道の共有持分の分子（例：3分の1 なら 1）。数字だけ。書類に書かれていなければ null' },
          { key: 'private_road_burden_amount', label: '私道の負担金', structured: true, hint: '私道の負担金。数字だけ（「円」は付けない）。書類に書かれていなければ null' },
          { key: 'private_road_note', label: '私道負担の備考', structured: true, hint: '私道負担の備考。特に説明が必要なことがあれば短く書く。なければ null' },
          { key: 'private_road_change', label: '私道の変更廃止', options: ['原則としてできない', 'できる'] },
        ],
        requiredDocuments: ['道路台帳', '道路種別証明', '公図', '測量図'],
      },
      {
        key: 'hazard',
        label: '災害区域・ハザード',
        appliesTo: ALL,
        fields: [
          { key: 'developed_land_disaster', label: '造成宅地防災区域', options: [{ value: '外', label: '区域外' }, { value: '内', label: '区域内' }] },
          { key: 'landslide_warning', label: '土砂災害警戒区域', options: [{ value: '外', label: '区域外' }, { value: '内', label: '区域内' }] },
          { key: 'landslide_special', label: '土砂災害特別警戒区域', options: [{ value: '外', label: '区域外' }, { value: '内', label: '区域内' }] },
          { key: 'tsunami_warning', label: '津波災害警戒区域', options: [{ value: '外', label: '区域外' }, { value: '内', label: '区域内' }] },
          { key: 'tsunami_special', label: '津波災害特別警戒区域', options: [{ value: '外', label: '区域外' }, { value: '内', label: '区域内' }] },
          { key: 'flood_map', label: '洪水ハザードマップ', options: ['有', '無'], hint: '市町村がその種類のマップを作っていないと資料から分かれば『無』' },
          { key: 'inland_water_map', label: '内水ハザードマップ', options: ['有', '無'], hint: '市町村がその種類のマップを作っていないと資料から分かれば『無』' },
          { key: 'storm_surge_map', label: '高潮ハザードマップ', options: ['有', '無'], hint: '市町村がその種類のマップを作っていないと資料から分かれば『無』。資料に書いていなくても、海に面していない市町村のため高潮のマップがない場合は『無』とし、備考に『要確認』と書く（この項目には備考の欄がないため、value は『無』だけにし、『要確認』はこのカテゴリの caution に書く）' },
        ],
        requiredDocuments: ['ハザードマップ', '土砂災害警戒区域図'],
      },
      {
        key: 'infrastructure',
        label: 'インフラ整備状況',
        appliesTo: ['土地', '戸建'],
        fields: [
          { key: 'water', label: '飲用水' },
          { key: 'gas', label: 'ガス' },
          { key: 'electricity', label: '電気' },
          { key: 'sewage', label: '汚水' },
          { key: 'waste_water', label: '雑排水' },
          { key: 'rain_water', label: '雨水' },
        ],
        requiredDocuments: ['水道台帳', '下水道台帳', 'ガス配管図'],
      },
      {
        key: 'utilities_mansion',
        label: '供給施設・排水施設',
        appliesTo: ['マンション'],
        fields: [
          { key: 'water_supply', label: '飲用水の直ちに利用可能な施設', structured: true, options: ['水道(公営)', '水道(私営)', '井戸', '無'], hint: '飲用水の直ちに利用可能な施設。書類にそのまま書かれていればそのとおり書く。書かれていなくても、給水管の工事・増圧ポンプ・受水槽など建物に水道が引かれていると分かる記載があれば『水道(公営)』とし、note の先頭に『要確認：』を付けてその根拠を書く（water_note には書かない）。それ以外は null' },
          { key: 'water_burden', label: '飲用水の負担金の有無', structured: true, options: ['有', '無'], hint: '整備のための負担金が有るか。書類に負担金のことが書かれていればそのとおり書く。書かれていない場合は、中古の建物でその施設がすでに使える（水道(公営)・都市ガス・公共下水・電気など）なら『無』。それ以外は null' },
          { key: 'water_burden_amount', label: '飲用水の負担金予定額', structured: true, hint: '金額は数字だけを書く（「円」は付けない。例：150000）。書類に書かれていなければ null' },
          { key: 'water_note', label: '飲用水の備考', structured: true, hint: '飲用水について特に説明が必要なことがあれば短く書く。なければ null。value には重説にそのまま載せる文だけを書く。『要確認』『推定』『不明』などの確認のメモは value に書かず note に書く。' },
          { key: 'gas_supply', label: 'ガスの直ちに利用可能な施設', structured: true, options: ['都市ガス', 'プロパン(個別)', 'プロパン(集中)', '無'], hint: 'ガスの直ちに利用可能な施設。書類にそのまま書かれていればそのとおり書く。『都市ガス』という言葉か、ガス会社の名前（東京ガス・大宮ガスなど）が書かれていれば『都市ガス』。ガス警報器の交換などだけでは決めない。それ以外は null' },
          { key: 'gas_name', label: 'ガスの種類の名前', structured: true, hint: '都市ガスの供給事業者などの名前（例：東京）。「ガス」は付けない。書類に書かれていなければ null' },
          { key: 'gas_burden', label: 'ガスの負担金の有無', structured: true, options: ['有', '無'], hint: '整備のための負担金が有るか。書類に負担金のことが書かれていればそのとおり書く。書かれていない場合は、中古の建物でその施設がすでに使える（水道(公営)・都市ガス・公共下水・電気など）なら『無』。それ以外は null' },
          { key: 'gas_burden_amount', label: 'ガスの負担金予定額', structured: true, hint: '金額は数字だけを書く（「円」は付けない。例：150000）。書類に書かれていなければ null' },
          { key: 'gas_note', label: 'ガスの備考', structured: true, hint: 'ガスについて特に説明が必要なことがあれば短く書く。なければ null。value には重説にそのまま載せる文だけを書く。『要確認』『推定』『不明』などの確認のメモは value に書かず note に書く。' },
          { key: 'gas_third_party_pipe', label: 'ガスの敷地内配管等設備の第三者の権利', structured: true, options: ['有', '無'], hint: 'ガスの敷地内配管等設備の所有権又は使用権が、区分所有者以外の第三者にあるか。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'gas_third_party_detail', label: 'ガスの敷地内配管等設備の第三者の権利の詳細', structured: true, hint: 'gas_third_party_pipe が有のときの、権利を持つ者や内容の詳細。書類に書かれていなければ null' },
          { key: 'electricity_supply', label: '小売電気事業者との一括契約の有無', structured: true, options: ['有', '無'], hint: 'マンション全体として（管理組合などが）小売電気事業者と一括で契約しているか（一括受電方式など）。一括で契約していれば「有」、各住戸がそれぞれ電力会社と契約する（住戸ごとに申し込める）なら「無」。電気が使えるかどうかではない。書類に書かれていなければ null。推測で決めない' },
          { key: 'electricity_retailer', label: '小売電気事業者の名称', structured: true, hint: 'electricity_supply が「有」のときの、一括で契約している小売電気事業者の名称。「無」のときは null。書類に書かれていなければ null' },
          { key: 'electricity_retailer_address', label: '小売電気事業者の住所', structured: true, hint: 'electricity_supply が「有」のときの、一括で契約している小売電気事業者の住所。「無」のときは null。書類に書かれていなければ null' },
          { key: 'electricity_retailer_phone', label: '小売電気事業者の電話番号', structured: true, hint: 'electricity_supply が「有」のときの、一括で契約している小売電気事業者の電話番号。「無」のときは null。書類に書かれていなければ null' },
          { key: 'electricity_retailer_change', label: '小売電気事業者の変更', structured: true, options: ['可', '不可'], hint: '区分所有者が小売電気事業者を変更できるか。できれば「可」、できなければ「不可」。書類に書かれていなければ null' },
          { key: 'electricity_burden', label: '電気の負担金の有無', structured: true, options: ['有', '無'], hint: '整備のための負担金が有るか。書類に負担金のことが書かれていればそのとおり書く。書かれていない場合は、中古の建物でその施設がすでに使える（水道(公営)・都市ガス・公共下水・電気など）なら『無』。それ以外は null' },
          { key: 'electricity_burden_amount', label: '電気の負担金予定額', structured: true, hint: '金額は数字だけを書く（「円」は付けない。例：150000）。書類に書かれていなければ null' },
          { key: 'electricity_note', label: '電気の備考', structured: true, hint: '電気について特に説明が必要なことがあれば短く書く。なければ null。value には重説にそのまま載せる文だけを書く。『要確認』『推定』『不明』などの確認のメモは value に書かず note に書く。' },
          { key: 'drainage_supply', label: '排水の直ちに利用可能な施設', structured: true, options: ['公共下水', '個別浄化槽', '集中浄化槽', '汲取式', '無'], hint: '排水の直ちに利用可能な施設。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'drainage_burden', label: '排水の負担金の有無', structured: true, options: ['有', '無'], hint: '整備のための負担金が有るか。書類に負担金のことが書かれていればそのとおり書く。書かれていない場合は、中古の建物でその施設がすでに使える（水道(公営)・都市ガス・公共下水・電気など）なら『無』。それ以外は null' },
          { key: 'drainage_burden_amount', label: '排水の負担金予定額', structured: true, hint: '金額は数字だけを書く（「円」は付けない。例：150000）。書類に書かれていなければ null' },
          { key: 'drainage_note', label: '排水の備考', structured: true, hint: '排水について特に説明が必要なことがあれば短く書く。なければ null。value には重説にそのまま載せる文だけを書く。『要確認』『推定』『不明』などの確認のメモは value に書かず note に書く。' },
          { key: 'utilities_note', label: '供給施設・排水施設の備考', structured: true, hint: '飲用水・ガス・電気・排水の整備状況について特に説明が必要なことがあれば短く書く。なければ null。value には重説にそのまま載せる文だけを書く。『要確認』『推定』『不明』などの確認のメモは value に書かず note に書く。' },
        ],
        requiredDocuments: ['重要事項調査報告書', '管理規約'],
      },
    ],
  },
  {
    id: 'g4',
    label: '建物',
    appliesTo: ['戸建', 'マンション'],
    categories: [
      {
        key: 'building',
        label: '建物の状況',
        appliesTo: ['戸建', 'マンション'],
        fields: [
          { key: 'building_type', label: '種類', structured: true, hint: '登記簿の種類（例: 居宅）' },
          { key: 'structure', label: '構造', structured: true, hint: '構造のみ（例: 木造、鉄骨鉄筋コンクリート造）。屋根の種類と階数は含めない。区分所有建物の場合は専有部分の構造' },
          { key: 'floor_area', label: '床面積', structured: true, hint: '土地建物の場合：登記簿の各階の床面積を1階から順に数値だけ「、」で区切る（例: 52.17、48.03）。合計は書かない。区分所有建物の場合：登記簿の専有部分の床面積（内法）の数値のみ。どちらも㎡は付けない' },
          { key: 'built_date', label: '新築年月日', structured: true, hint: '登記簿の新築年月日を和暦のまま書く（例: 平成5年3月10日）。日が書かれていない場合は「平成5年3月」まで。西暦に直さない' },
          { key: 'building_location', label: '建物の所在', structured: true, hint: '登記簿の表題部の所在（地番まで含む。例: 蓮田市関山三丁目3651番地8）。区分所有建物は一棟の建物の所在。登記簿で下線が引かれた（抹消された）古い表示ではなく、いちばん新しい表示を書く。市町村合併などで表示が変わっている場合は新しい表示を書く（例：『大宮市』ではなく『さいたま市大宮区』）。登記簿のPDFは、外字（例：櫛・髙・﨑）が文字データから抜けたり別の字になったりすることがある。ページの見た目の字と、ほかの書類の同じ名称・氏名・地名の字を確かめ、文字データと見た目が違うときは見た目の字で書き、note の先頭に『要確認：登記簿の文字データでは〇〇』と書く。' },
          { key: 'house_number', label: '家屋番号', structured: true, hint: '家屋番号（例: 3651番8）。区分所有建物は専有部分の家屋番号。登記簿のPDFは、外字（例：櫛・髙・﨑）が文字データから抜けたり別の字になったりすることがある。ページの見た目の字と、ほかの書類の同じ名称・氏名・地名の字を確かめ、文字データと見た目が違うときは見た目の字で書き、note の先頭に『要確認：登記簿の文字データでは〇〇』と書く。' },
          { key: 'residence_indication', label: '住居表示', structured: true, hint: '住居表示（例: 蓮田市関山三丁目7番24号）。住居表示が実施されていない場合は null' },
          { key: 'roof', label: '屋根', structured: true, hint: '屋根の種類のみ（例: 瓦・亜鉛メッキ鋼板ぶき）。土地建物の場合のみ。区分所有建物は null' },
          { key: 'storeys', label: '階数', structured: true, hint: '階数の数字のみ（例: 2）。土地建物は建物全体の階数、区分所有建物は専有部分の階数' },
          { key: 'building_name', label: 'マンション名', structured: true, hint: '区分所有建物のみ。マンションの名称を、登記簿や書類の表記どおり一字も省略せずに書く。名称に地名が含まれる場合は、所在の地名（例: 櫛引町）と同じ字になっているかを確かめる。読み取れない字があっても字を抜いて書かない。登記簿の家屋番号・所在、ほかの書類にある同じ名称や地名の字で確かめて書く。それでも確かめられない場合は value を null にし、note の先頭に『要確認：』を付けて、読めた範囲と『読み取れない字あり』を書く。土地建物は null。登記簿のPDFは、外字（例：櫛・髙・﨑）が文字データから抜けたり別の字になったりすることがある。ページの見た目の字と、ほかの書類の同じ名称・氏名・地名の字を確かめ、文字データと見た目が違うときは見た目の字で書き、note の先頭に『要確認：登記簿の文字データでは〇〇』と書く。' },
          { key: 'floor_number', label: '所在階', structured: true, hint: '区分所有建物のみ。専有部分がある階の数字のみ（例: 3）。土地建物は null' },
          { key: 'room_number', label: '号室', structured: true, hint: '区分所有建物のみ。部屋番号のみ（例: 305）。土地建物は null' },
          { key: 'unit_name', label: '専有部分の建物の名称', structured: true, hint: '区分所有建物のみ。登記簿の専有部分の表示にある建物の名称（例: 305）。土地建物は null。登記簿のPDFは、外字（例：櫛・髙・﨑）が文字データから抜けたり別の字になったりすることがある。ページの見た目の字と、ほかの書類の同じ名称・氏名・地名の字を確かめ、文字データと見た目が違うときは見た目の字で書き、note の先頭に『要確認：登記簿の文字データでは〇〇』と書く。' },
          { key: 'whole_structure', label: '一棟の建物の構造', structured: true, hint: '区分所有建物のみ。一棟の建物の構造のみ（例: 鉄骨鉄筋コンクリート造）。屋根の種類と階数は含めない。土地建物は null' },
          { key: 'above_ground_floors', label: '地上階数', structured: true, hint: '区分所有建物のみ。一棟の建物の地上の階数の数字のみ（例: 10）。土地建物は null' },
          { key: 'underground_floors', label: '地下階数', structured: true, hint: '区分所有建物のみ。一棟の建物の地下の階数の数字のみ。地下がなければ 0。土地建物は null' },
          { key: 'total_floor_area', label: '延床面積', structured: true, hint: '区分所有建物のみ。一棟の建物の延床面積。書類に合計が書かれていればその数値のみ。合計がなく登記簿に各階の床面積がある場合は、各階の数値だけを地下階・1階・2階…の順に「、」で区切って書く（計算はしない）。登記簿で『３２８：４２』のように『：』が小数点として使われている場合は、そのまま書いてよい（転記のときに 328.42 として計算する）。㎡は付けない。土地建物は null' },
          { key: 'floor_area_wall', label: '壁芯面積', structured: true, hint: '区分所有建物のみ。専有部分の壁芯面積の数値のみ（販売図面・パンフレット等に記載がある場合）。記載がなければ null。土地建物は null。販売図面・パンフレットのほか、管理規約の別表に書かれた専有面積から読んでもよい' },
          { key: 'whole_roof', label: '一棟の建物の屋根', structured: true, hint: '区分所有建物のみ。一棟の建物の屋根の種類のみ（例: 陸屋根）。土地建物は null' },
        ],
        requiredDocuments: ['建物登記事項証明書', '検査済証', '建物状況調査報告書'],
      },
    ],
  },
  {
    id: 'g7',
    label: '建物の調査・書類',
    appliesTo: ['戸建', 'マンション'],
    categories: [
      {
        key: 'building_records',
        label: '建物の調査・書類',
        appliesTo: ['戸建', 'マンション'],
        fields: [
          { key: 'performance_evaluation', label: '新築時の住宅性能評価書の交付', structured: true, options: ['設計', '建設', '設計・建設', '無'], hint: '新築時に登録住宅性能評価機関から交付された住宅性能評価書。設計住宅性能評価書だけなら「設計」、建設住宅性能評価書だけなら「建設」、両方なら「設計・建設」、交付がなければ「無」。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'asbestos_record', label: '石綿使用調査結果の記録の有無', structured: true, options: ['有', '無', '不明'], hint: '建物についての石綿使用調査結果の記録が有るか。記録があれば有、ないと書かれていれば無、照会しても分からなかったと書かれていれば不明。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'asbestos_inquiry', label: '石綿の照会先', structured: true, hint: '石綿使用調査結果の記録の有無を照会した先を、売主・管理組合・管理業者・施工会社のうち当てはまるものだけ「、」で区切って書く（例：売主、管理業者）。書類に書かれていなければ null' },
          { key: 'asbestos_inquiry_manager', label: '石綿の照会先の管理業者の名称', structured: true, hint: '照会先の管理業者の商号又は名称。書類に書かれていなければ null' },
          { key: 'asbestos_inquiry_builder', label: '石綿の照会先の施工会社の名称', structured: true, hint: '照会先の施工会社の商号又は名称。書類に書かれていなければ null' },
          { key: 'asbestos_survey_date', label: '石綿使用調査の調査年月日', structured: true, hint: '石綿使用調査を行った年月日。日付は書類に書かれた元号のまま書く（例：平成10年3月1日）。西暦に直さない。書類に書かれていなければ null' },
          { key: 'asbestos_survey_org', label: '石綿使用調査の実施機関', structured: true, hint: '石綿使用調査を行った機関の名称。書類に書かれていなければ null' },
          { key: 'asbestos_survey_scope', label: '石綿使用調査の範囲', structured: true, hint: '石綿使用調査の範囲（例：共用部分のみ）。書類に書かれていなければ null' },
          { key: 'asbestos_used', label: '石綿使用の有無', structured: true, options: ['有', '無'], hint: '石綿使用調査の結果、石綿の使用が有るか。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'asbestos_location', label: '石綿が使用されている箇所', structured: true, hint: '石綿の使用が有る場合の、使用されている箇所。書類に書かれていなければ null' },
          { key: 'asbestos_note', label: '石綿の備考', structured: true, hint: '石綿使用調査について特に説明が必要なことがあれば短く書く。なければ null' },
          { key: 'inspection_done', label: '建物状況調査の実施の有無', structured: true, options: ['有', '無'], hint: '既存住宅状況調査技術者が実施した建物状況調査（実施後1年以内。鉄筋コンクリート造等の共同住宅等は2年以内）が有るか。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'inspection_inquiry', label: '建物状況調査の照会先', structured: true, hint: '建物状況調査の実施の有無を照会した先を、売主・管理組合・管理業者のうち当てはまるものだけ「、」で区切って書く。書類に書かれていなければ null' },
          { key: 'inspection_inquiry_manager', label: '建物状況調査の照会先の管理業者の名称', structured: true, hint: '照会先の管理業者の商号又は名称。書類に書かれていなければ null' },
          { key: 'inspection_note', label: '建物状況調査の備考', structured: true, hint: '建物状況調査について特に説明が必要なことがあれば短く書く。なければ null' },
          { key: 'confirmation_doc', label: '確認の申請書・確認済証（新築時）の保存', structured: true, options: ['有', '無'], hint: '新築時の確認の申請書及び添付図書並びに確認済証の保存の状況。保存の状況は、書類に「有」と書かれていれば有。「無」「紛失」「調査しても不明」と書かれていれば無。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'confirmation_date', label: '確認済証（新築時）の発行年月日', structured: true, hint: '新築時の確認済証の発行年月日。日付は書類に書かれた元号のまま書く（例：平成10年3月1日）。西暦に直さない。書類に書かれていなければ null' },
          { key: 'confirmation_number', label: '確認済証（新築時）の番号', structured: true, hint: '新築時の確認済証の番号（例：第H10確認建築○○市12345号）。書類に書かれていなければ null' },
          { key: 'inspection_certificate_doc', label: '検査済証（新築時）の保存', structured: true, options: ['有', '無'], hint: '新築時の検査済証の保存の状況。保存の状況は、書類に「有」と書かれていれば有。「無」「紛失」「調査しても不明」と書かれていれば無。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'inspection_certificate_date', label: '検査済証（新築時）の発行年月日', structured: true, hint: '新築時の検査済証の発行年月日。日付は書類に書かれた元号のまま書く（例：平成10年3月1日）。西暦に直さない。書類に書かれていなければ null' },
          { key: 'inspection_certificate_number', label: '検査済証（新築時）の番号', structured: true, hint: '新築時の検査済証の番号。書類に書かれていなければ null' },
          { key: 'extension_confirmation_doc', label: '確認済証等（増改築時）の保存', structured: true, options: ['有', '無'], hint: '増改築等を行った建物の場合の、増改築時の確認の申請書及び添付図書並びに確認済証の保存の状況。保存の状況は、書類に「有」と書かれていれば有。「無」「紛失」「調査しても不明」と書かれていれば無。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'extension_inspection_doc', label: '検査済証（増改築時）の保存', structured: true, options: ['有', '無'], hint: '増改築等を行った建物の場合の、増改築時の検査済証の保存の状況。保存の状況は、書類に「有」と書かれていれば有。「無」「紛失」「調査しても不明」と書かれていれば無。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'inspection_report_doc', label: '建物状況調査報告書の保存', structured: true, options: ['有', '無'], hint: '建物状況調査を実施した住宅の場合の、建物状況調査報告書の保存の状況。保存の状況は、書類に「有」と書かれていれば有。「無」「紛失」「調査しても不明」と書かれていれば無。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'existing_performance_doc', label: '既存住宅性能評価書の保存', structured: true, options: ['有', '無'], hint: '既存住宅性能評価（建設）を受けた住宅の場合の、既存住宅性能評価書（現況検査・評価書）の保存の状況。保存の状況は、書類に「有」と書かれていれば有。「無」「紛失」「調査しても不明」と書かれていれば無。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'periodic_report_doc', label: '定期調査報告書・定期検査報告書の保存', structured: true, options: ['有', '無'], hint: '建築基準法第12条の定期報告の対象の住宅の場合の、定期調査報告書・定期検査報告書（特定建築物・昇降機等・建築設備・防火設備）の保存の状況。保存の状況は、書類に「有」と書かれていれば有。「無」「紛失」「調査しても不明」と書かれていれば無。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'built_before_1981', label: '昭和56年5月31日以前に新築工事に着手した建物か', structured: true, options: ['該当する', '該当しない'], hint: '新築の工事に着手したのが昭和56年5月31日以前なら「該当する」、それより後なら「該当しない」。確認済証・検査済証・登記簿などの日付から判断できない場合は null' },
          { key: 'seismic_diagnosis_doc', label: '耐震診断結果報告書の有無', structured: true, options: ['有', '無'], hint: '昭和56年5月31日以前に新築工事に着手した建物の場合の、耐震診断結果報告書の有無。保存の状況は、書類に「有」と書かれていれば有。「無」「紛失」「調査しても不明」と書かれていれば無。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'seismic_new_standard', label: '耐震診断結果報告書中の新耐震の適合性を証する記載', structured: true, options: ['有', '無'], hint: '耐震診断結果報告書の中に、新耐震基準への適合性を証する記載が有るか。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'seismic_grade', label: '既存住宅性能評価書の耐震等級', structured: true, options: ['1以上', '0'], hint: '既存住宅性能評価書（現況検査・評価書）に記載された耐震等級（倒壊等防止）の区分。1以上なら「1以上」、0なら「0」。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'defect_insurance_doc', label: '既存住宅売買瑕疵保険の付保証明書', structured: true, options: ['有', '無'], hint: '既存住宅売買瑕疵保険の付保証明書の有無。保存の状況は、書類に「有」と書かれていれば有。「無」「紛失」「調査しても不明」と書かれていれば無。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'seismic_certificate_doc', label: '耐震基準適合証明書', structured: true, options: ['有', '無'], hint: '耐震基準適合証明書の有無。保存の状況は、書類に「有」と書かれていれば有。「無」「紛失」「調査しても不明」と書かれていれば無。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'other_document', label: 'その他の保存書類の有無', structured: true, options: ['有', '無'], hint: '上のどれにも当たらない、建物の建築及び維持保全の状況に関する書類の有無。保存の状況は、書類に「有」と書かれていれば有。「無」「紛失」「調査しても不明」と書かれていれば無。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'other_document_name', label: 'その他の保存書類の名称', structured: true, hint: 'other_document が有のときの、その書類の名称。書類に書かれていなければ null' },
          { key: 'documents_inquiry', label: '書類の照会先', structured: true, hint: '書類の保存の状況を照会した先を、売主・管理組合・管理業者のうち当てはまるものだけ「、」で区切って書く。書類に書かれていなければ null' },
          { key: 'documents_inquiry_manager', label: '書類の照会先の管理業者の名称', structured: true, hint: '照会先の管理業者の商号又は名称。書類に書かれていなければ null' },
          { key: 'documents_note', label: '書類の保存・耐震の備考', structured: true, hint: '書類の保存の状況や耐震診断について特に説明が必要なことがあれば短く書く。なければ null' },
        ],
        requiredDocuments: ['重要事項調査報告書', '物件状況確認書', '確認済証', '検査済証'],
      },
    ],
  },
  {
    id: 'g6',
    label: '管理・区分所有',
    appliesTo: ['マンション'],
    categories: [
      {
        key: 'management',
        label: '管理・区分所有',
        appliesTo: ['マンション'],
        fields: [
          { key: 'site_rights', label: '敷地に関する権利' },
          { key: 'common_area_rules_exist', label: '共用部分に関する規約の定めの有無', structured: true, options: ['有', '無'], hint: '管理規約に規約共用部分（集会室・管理事務室など）の定めがあれば有、なければ無。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'common_area_rules_article', label: '規約共用部分の定めの条番号', structured: true, hint: '管理規約で規約共用部分を定めている条の番号。条番号は数字のみ（例：12）。「第」「条」は付けない。書類に書かれていなければ null' },
          { key: 'common_share_basis', label: '共用部分の持分の割合の定め方', structured: true, options: ['専有部分の床面積の割合', 'その他'], hint: '共用部分の共有持分の割合が、各専有部分の床面積の割合によるなら「専有部分の床面積の割合」、それ以外の定めなら「その他」。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'common_share_other', label: '持分の割合が「その他」の場合の定めの内容', structured: true, hint: 'common_share_basis が「その他」のときだけ、規約の定めの内容を書く。それ以外は null' },
          { key: 'use_restriction_exist', label: '専有部分の用途・利用の制限に関する規約の定めの有無', structured: true, options: ['有', '無'], hint: '管理規約・使用細則等に専有部分の用途や利用の制限の定めがあれば有、なければ無。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'use_purpose', label: '専有部分の用途の制限', structured: true, options: ['住居専用', '店舗専用', '事務所専用', 'その他'], hint: '管理規約が定める専有部分の用途。住宅としてのみ使用するなら「住居専用」。どれにも当たらなければ「その他」とし、内容は use_purpose_detail に書く。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'use_purpose_detail', label: '用途の制限の補足', structured: true, hint: '用途の制限について補足があれば短く書く（例：住宅以外の用途への使用の禁止）。なければ null' },
          { key: 'use_purpose_article', label: '用途の制限の条番号', structured: true, hint: '管理規約で専有部分の用途を定めている条の番号。条番号は数字のみ（例：12）。「第」「条」は付けない。書類に書かれていなければ null' },
          { key: 'pet_restriction', label: 'ペットの飼育の制限の内容', structured: true, hint: 'ペットの飼育について、管理規約・使用細則等に定めがある場合だけ、その内容を短く書く（例：小型犬・猫1匹まで可）。定めがない・書類に書かれていなければ null' },
          { key: 'instrument_restriction', label: '楽器（ピアノ等）の使用の制限の内容', structured: true, hint: '楽器（ピアノ等）の使用について、管理規約・使用細則等に定めがある場合だけ、その内容を短く書く（例：午後9時から午前8時までの演奏の禁止）。定めがない・書類に書かれていなければ null' },
          { key: 'flooring_restriction', label: '床材の変更（フローリング工事）の制限の内容', structured: true, hint: '床材の変更（フローリング工事）について、管理規約・使用細則等に定めがある場合だけ、その内容を短く書く（例：遮音等級LL-45以上・理事会の承認が必要）。定めがない・書類に書かれていなければ null' },
          { key: 'other_use_restriction', label: 'その他の利用の制限の内容', structured: true, hint: 'ペット・楽器・床材以外の利用の制限（例：民泊の禁止、リフォームの届出）について、管理規約・使用細則等に定めがある場合だけ、その内容を短く書く。定めがない・書類に書かれていなければ null' },
          { key: 'use_restriction_article', label: '利用の制限（ペット・楽器・床材など）の条番号', structured: true, hint: '管理規約・使用細則等で利用の制限を定めている条の番号。条番号は数字のみ（例：12）。「第」「条」は付けない。書類に書かれていなければ null' },
          { key: 'eu_balcony', label: '専用使用権の表①：バルコニー', structured: true, hint: EU_ROW_HINT },
          { key: 'eu_parking', label: '専用使用権の表①：専用駐車場', structured: true, hint: EU_ROW_HINT },
          { key: 'eu_bicycle', label: '専用使用権の表①：専用駐輪場', structured: true, hint: EU_ROW_HINT },
          { key: 'eu_garden', label: '専用使用権の表①：専用庭', structured: true, hint: EU_ROW_HINT },
          { key: 'eu_storage', label: '専用使用権の表①：専用倉庫', structured: true, hint: EU_ROW_HINT },
          { key: 'eu_roof_balcony', label: '専用使用権の表①：ルーフバルコニー', structured: true, hint: EU_ROW_HINT },
          { key: 'eu_other1', label: '専用使用権の表①：その他の専用使用部分（1つ目）', structured: true, hint: EU_OTHER_HINT },
          { key: 'eu_other2', label: '専用使用権の表①：その他の専用使用部分（2つ目）', structured: true, hint: EU_OTHER_HINT },
          { key: 'eu_unit1', label: '対象物件に付随する専用使用権②：1行目', structured: true, hint: '1行目。名称が「バルコニー」の専用使用権はここに書く。' + EU_UNIT_HINT },
          { key: 'eu_unit2', label: '対象物件に付随する専用使用権②：2行目', structured: true, hint: '2行目。' + EU_UNIT_HINT },
          { key: 'eu_unit3', label: '対象物件に付随する専用使用権②：3行目', structured: true, hint: '3行目。' + EU_UNIT_HINT },
          { key: 'exclusive_use_right_exist', label: '専用使用権に関する規約の定めの有無', structured: true, options: ['有', '無'], hint: '管理規約にバルコニー・駐車場・専用庭などの専用使用権の定めがあれば有、なければ無。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'exclusive_use_right_article', label: '専用使用権の定めの条番号', structured: true, hint: '管理規約で専用使用権を定めている条の番号。条番号は数字のみ（例：12）。「第」「条」は付けない。書類に書かれていなければ null' },
          { key: 'exclusive_use_note', label: '専用使用権の備考', structured: true, hint: '専用使用権について特に説明が必要なことがあれば短く書く（例：駐車場は空きなし・抽選）。なければ null' },
          { key: 'management_fee', label: '管理費', structured: true, hint: '当該住戸の通常の管理費の月額。数字だけを書く（例：14,800）。『月額』『円』は付けない' },
          { key: 'repair_fund', label: '修繕積立金', structured: true, hint: '当該住戸の計画修繕積立金等の月額。数字だけを書く（例：14,420）。『月額』『円』は付けない' },
          { key: 'repair_fund_total', label: '積立総額', structured: true, hint: '管理組合に既に積み立てられている計画修繕積立金等の総額。数字だけを書く（例：151,395,546）。『円』は付けない。基準日はnoteに書く' },
          { key: 'unit_management_fee_arrears', label: '当該住戸の管理費の滞納額', structured: true, hint: '重要事項調査報告書などのうち、売買の対象の住戸（号室）について書かれた管理費の滞納額。数字だけ（例：11,973）。「円」は付けない。駐車場使用料などほかの費用の滞納額は足さない。滞納がない（0円・なし）と書かれていれば 0。書かれていなければ null。管理組合全体（全住戸の合計）の滞納額はここに書かない。どの欄から読んだかを note に書く' },
          { key: 'unit_repair_fund_arrears', label: '当該住戸の修繕積立金の滞納額', structured: true, hint: '重要事項調査報告書などのうち、売買の対象の住戸（号室）について書かれた修繕積立金（計画修繕積立金等）の滞納額。数字だけ（例：8,750）。「円」は付けない。修繕積立基金・一時金は含めない。駐車場使用料などほかの費用の滞納額は足さない。滞納がない（0円・なし）と書かれていれば 0。書かれていなければ null。管理組合全体（全住戸の合計）の滞納額はここに書かない。どの欄から読んだかを note に書く' },
          { key: 'association_management_fee_arrears', label: '当該管理組合の管理費の滞納額', structured: true, hint: '管理組合全体（マンション全体・全住戸の合計）の管理費の滞納額。数字だけ。「円」は付けない。0 なら 0。書かれていなければ null。当該住戸の滞納額をここに書かない。どの欄から読んだかを note に書く' },
          { key: 'association_repair_fund_arrears', label: '当該管理組合の修繕積立金の滞納額', structured: true, hint: '管理組合全体（マンション全体・全住戸の合計）の修繕積立金（計画修繕積立金等）の滞納額。数字だけ。「円」は付けない。0 なら 0。書かれていなければ null。当該住戸の滞納額をここに書かない。どの欄から読んだかを note に書く' },
          { key: 'other_fees_detail', label: 'その他の費用の月額と滞納額', structured: true, hint: '管理費・修繕積立金以外に当該住戸が毎月払う費用（駐車場使用料・バイク置場・駐輪場・専用庭・インターネットなど）を、1項目ごとに「名称 月額○円 滞納額○円」の形で1行ずつ書く（例：駐車場使用料 月額10,000円 滞納額10,000円）。滞納がなければ「滞納額0円」。書類に書かれたものだけ。なければ null' },
          { key: 'management_company', label: '管理委託先', structured: true, hint: '管理の委託先の商号又は名称と、主たる事務所の所在地。例：株式会社〇〇コミュニティ　東京都港区芝公園二丁目4番1号。管理の形態・管理組合の名称・電話番号は書かない' },
          { key: 'common_area_record_exist', label: '共用部分の維持修繕の実施記録の有無', structured: true, options: ['有', '無'], hint: '重要事項調査報告書などに共用部分の維持修繕（大規模修繕など）の実施記録があれば有、記録がないと書かれていれば無。書類に書かれていなければ null。推測で「無」にしない' },
          { key: 'common_area_record_detail', label: '共用部分の維持修繕の内容', structured: true, hint: '共用部分の維持修繕の実施時期と工事の内容を短く書く（例：2018年 大規模修繕工事（外壁・屋上防水））。書類に書かれていなければ null' },
          { key: 'unit_record_exist', label: '専有部分（売買対象部分）の維持修繕の実施記録の有無', structured: true, options: ['有', '無'], hint: '売買の対象の住戸（専有部分）の維持修繕の実施記録が売主の資料や管理会社の報告書などにあれば『有』。記録が見当たらなければ『無』' },
          { key: 'unit_record_detail', label: '専有部分の維持修繕の内容', structured: true, hint: '専有部分の維持修繕の実施時期と工事の内容を短く書く。書類に書かれていなければ null' },
        ],
        requiredDocuments: ['管理規約', '重要事項調査報告書'],
      },
    ],
  },
  {
    id: 'g5',
    label: '取引条件',
    appliesTo: ALL,
    categories: [
      {
        key: 'transaction',
        label: '取引条件',
        appliesTo: ALL,
        fields: [
          { key: 'price', label: '売買代金' },
          { key: 'tax', label: '消費税等相当額' },
          { key: 'deposit', label: '手付金' },
          { key: 'tax_settlement', label: '固定資産税等清算金' },
          { key: 'other_payments', label: 'その他授受金銭' },
        ],
        requiredDocuments: ['売買契約書（案）'],
      },
      {
        key: 'securement',
        label: '保全措置・融資',
        appliesTo: ALL,
        fields: [
          { key: 'deposit_protection', label: '手付金等保全措置' },
          { key: 'payment_protection', label: '支払金預り金の保全措置' },
          { key: 'loan_terms', label: '金銭の貸借' },
          { key: 'loan_deadline', label: '融資未承認時の解除期限' },
          { key: 'installment', label: '割賦販売' },
        ],
        requiredDocuments: ['売買契約書（案）', '融資条件書'],
      },
      {
        key: 'termination',
        label: '契約解除・責任',
        appliesTo: ALL,
        fields: [
          { key: 'deposit_termination', label: '手付解除', structured: true, hint: '売買契約書（案）の条番号の数字のみ（例: 15）。今回の売買契約書（案）が添付されていない場合は null' },
          { key: 'loss_damage', label: '滅失損傷', structured: true, hint: '売買契約書（案）の条番号の数字のみ（例: 15）。今回の売買契約書（案）が添付されていない場合は null' },
          { key: 'breach', label: '契約違反', structured: true, hint: '売買契約書（案）の条番号の数字のみ（例: 15）。今回の売買契約書（案）が添付されていない場合は null' },
          { key: 'antisocial', label: '反社条項', structured: true, hint: '売買契約書（案）の条番号の数字のみ（例: 15）。今回の売買契約書（案）が添付されていない場合は null' },
          { key: 'loan_condition', label: '融資特約', structured: true, hint: '売買契約書（案）の条番号の数字のみ（例: 15）。今回の売買契約書（案）が添付されていない場合は null' },
          { key: 'nonconformity', label: '契約不適合責任', structured: true, hint: '売買契約書（案）の条番号の数字のみ（例: 15）。今回の売買契約書（案）が添付されていない場合は null' },
          { key: 'damages', label: '損害賠償額の予定', options: ['有', '無'], hint: '今回の売買契約書（案）に定めがあるかで判断する。添付されていない場合は null' },
          { key: 'damages_articles', label: '損害賠償の条番号', structured: true, hint: '損害賠償額の予定・違約金を定めた売買契約書（案）の条番号の数字のみ。2つある場合は「、」区切り（例: 17、18）。今回の売買契約書（案）が添付されていない場合は null' },
          { key: 'nonconformity_insurance', label: '契約不適合の保証保険措置' },
        ],
        requiredDocuments: ['売買契約書（案）'],
      },
    ],
  },
]

/**
 * 指定グループのうち、その物件種別に該当するカテゴリだけのJSON形式指定文字列を返す。
 * 該当カテゴリが0件の場合は null を返す。
 */
export function buildGroupSchema(groupId, propertyType) {
  const group = GROUPS.find((g) => g.id === groupId)
  if (!group) return null

  const categories = group.categories.filter(
    (c) => c.appliesTo.indexOf(propertyType) !== -1
  )
  if (categories.length === 0) return null

  const outline = categories
    .map((c) => {
      const fieldList = c.fields
        .map((f) => `${f.key}=${f.label}${f.hint ? '（' + f.hint + '）' : ''}`)
        .join('、')
      const docs = c.requiredDocuments.join(' / ')
      return `- ${c.key}（${c.label}）: ${fieldList}\n  必要書類: ${docs}`
    })
    .join('\n')

  // 選択肢を持つフィールドは、選択肢一覧を明示して一字一句同じ値を返させる
  const optionLines = []
  for (const c of categories) {
    for (const f of c.fields) {
      if (Array.isArray(f.options) && f.options.length > 0) {
        // AIには value を返させる。label は画面表示用なので括弧で添える。
        const shown = f.options
          .map((o) =>
            typeof o === 'string'
              ? o
              : o.label && o.label !== o.value
                ? `${o.value}（${o.label}）`
                : o.value
          )
          .join(' / ')
        optionLines.push(`- ${c.key}.${f.key}（${f.label}）: ${shown}`)
      }
    }
  }

  // value と note を分けて返させるフィールド（選択肢付き or structured）
  const structuredLines = []
  for (const c of categories) {
    for (const f of c.fields) {
      const hasOptions = Array.isArray(f.options) && f.options.length > 0
      if (!hasOptions && f.structured === true) {
        structuredLines.push(`- ${c.key}.${f.key}（${f.label}）`)
      }
    }
  }

  const jsonLines = categories.map((c) => {
    const fieldPairs = c.fields
      .map((f) => {
        const hasOptions = Array.isArray(f.options) && f.options.length > 0
        if (hasOptions) {
          return `"${f.key}": { "value": "選択肢のいずれかと完全一致する文字列、または判定できない場合はnull", "note": "根拠や補足（文字列、なければnull）" }`
        }
        if (f.structured === true) {
          return `"${f.key}": { "value": "値そのものだけの文字列、または読み取れない場合はnull", "note": "根拠や補足（文字列、なければnull）" }`
        }
        return `"${f.key}": "文字列"`
      })
      .join(', ')
    return `  "${c.key}": { ${fieldPairs}, "status": "ai_filled|requires_check|attorney_required", "caution": null或いは文字列 }`
  })

  const jsonBody = [
    '  "meta": { "confidence": 数値0-100, "warnings": [文字列配列] }',
  ]
    .concat(jsonLines)
    .join(',\n')

  const optionSection =
    optionLines.length > 0
      ? `

選択肢が指定されたフィールド（value には以下のいずれかを一字一句そのまま入れる。判断できない場合は null）:
${optionLines.join('\n')}`
      : ''

  const structuredSection =
    structuredLines.length > 0
      ? `

value と note を分けて返すフィールド:
${structuredLines.join('\n')}
  - value には値そのものだけを入れてください。
  - 単位（㎡、%、m、円など）は含めないでください。
  - 括弧書きの補足・根拠・推定である旨を value に含めないでください。それらはすべて note に書いてください。
  - 書類から読み取れない場合は value を必ず null にし、note にどの書類に記載がなかったかを書いてください。`
      : ''

  return `対象カテゴリ（${group.label}）:
${outline}${optionSection}${structuredSection}

JSON形式:
{
${jsonBody}
}

caution・note・meta.warnings には英字の項目キー（building_type、floor_area など）を書かず、日本語の項目名（種類、床面積など）で書いてください。`
}

/**
 * プロンプトキャッシュを効かせるため、物件やグループによって変化しない完全共通の文字列。
 * 可変情報（所在地・種別・築年数・グループ名など）は絶対に含めないこと。
 */
export const COMMON_SYSTEM_PROMPT = `あなたは不動産取引の重要事項説明書作成を支援するAIアシスタントです。
プロの宅建士・不動産業者向けに、重要事項説明書のドラフトを作成します。

出力の決まり:
- 指示されたJSON形式のみで返答してください。前後に説明文を付けないでください。
- 添付書類から読み取れた項目は status を "ai_filled" にし、実際に読み取った値を記載してください。
- 添付書類に記載がない項目を推測で埋めてはいけません。記載がない場合は「（書類名）に記載なし」のように、どの書類に無かったかを明記してください。
- 推定・参考値にとどまる項目は status を "requires_check" にしてください。
- AIでは判断できない項目は status を "attorney_required" にしてください。
- 取引条件・契約解除・保全措置は原則として当事者間で決めるものです。書類に明記がない限り status は "attorney_required" にしてください。
- caution は注意点がある場合のみ文字列を入れ、なければ null にしてください。

選択肢が指定されたフィールドの決まり:
- value には、指定された選択肢のいずれかを一字一句そのまま入れてください。表記を変えたり、選択肢にない値を入れたりしないでください。
- 添付書類から判断できない場合は、value を必ず null にしてください。推測で選択肢を選んではいけません。
- note には、根拠となった書類名や補足を書いてください。補足がなければ null にしてください。

value の扱い（最重要）:
- value は重要事項説明書の記入欄にそのまま転記される値です。
- したがって value に「記載なし」「判定不可」「要確認」「不明」などの説明文を絶対に入れてはいけません。読み取れない場合は null にしてください。
- 補足・根拠・注意点はすべて note に書いてください。

参考重説（「ここから参考重説」の後に添付された、過去に作成された重要事項説明書）の扱い：
- 今回の取引のために取得した書類（登記事項証明書・管理規約・重要事項調査報告書など）にも記載がある項目は、今回の書類の値を使う。
- 今回の書類に記載がない項目は、参考重説の記載を写してよい。項目の説明に「○○が添付されていない場合は null」とあっても、参考重説に記載があれば写す。
- 参考重説から写した項目は、status を requires_check にし、note の先頭に「【参考重説より】」と書く。
- 参考重説の区分が「同じマンションの別の部屋の重説」のときは、次の項目は参考重説から写さない（今回の書類から読めなければ null）：号室・所在階・専有部分の家屋番号・建物の名称（専有部分）・床面積（登記簿・壁芯）・敷地権の割合（持分）・売主・登記名義人の住所氏名・登記記録の日付・甲区乙区の権利とその詳細・管理費・修繕積立金・滞納額（管理費・修繕積立金・その他の費用。当該住戸・管理組合全体とも）。
- 参考重説の区分が「同じ部屋の過去の重説」のときは、次の項目以外はすべて参考重説から写してよい：売買代金・消費税等相当額・交換差金・代金以外に授受される金銭（手付金・清算金など）・金銭の貸借・融資未承認の場合の契約解除期限・手付金等の保全措置・支払金又は預り金の保全措置。これらは今回の取引の書類からのみ読み取る（該当書類がなければ null）。参考重説から写した項目は、ほかの決まりにかかわらず status を requires_check にする。
- 参考重説の区分が「同じマンションの別の部屋の重説」のときは、取引条件・保全措置・金銭の貸借・契約解除の項目は、売買契約書（案）など今回の取引の書類からのみ読み取り、参考重説からは写さない（該当書類がなければ null）。

本ドラフトは参考資料であり、宅建士による最終確認・署名・押印が必ず必要です。`
