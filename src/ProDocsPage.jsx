import { useState, useEffect, useRef } from 'react'
import { ChevronUp, ChevronDown, ChevronRight, ArrowLeft, X, FileSpreadsheet, Download } from 'lucide-react'
import { GROUPS } from '../lib/juusetsu-schema.js'
import { supabase } from './supabaseClient'

const MAX_TOTAL_FILE_BYTES = 20 * 1024 * 1024
// 書類の置き場所（Supabase Storage のバケット）
const DOCS_BUCKET = 'juusetsu-docs'
const COMPANY_PROFILE_KEY = 'juusetsu_company_profile_v1'
// 自社情報の項目（key は Excel マップの cover の項目名と同じ）
const COMPANY_FIELDS = [
  { key: 'company_address', label: '主たる事務所所在地' },
  { key: 'company_tel', label: 'TEL' },
  { key: 'company_name', label: '商号又は名称' },
  { key: 'company_representative', label: '代表者の氏名' },
  { key: 'license_authority', label: '免許権者（例: 埼玉県知事）' },
  { key: 'license_renewal', label: '更新回数' },
  { key: 'license_number', label: '免許番号' },
]
// 宅建士の項目（複数登録できる。key は Excel マップの cover の項目名と同じ）
const AGENT_FIELDS = [
  { key: 'agent_name', label: '宅建士の氏名' },
  { key: 'agent_reg_pref', label: '登録番号（都道府県）' },
  { key: 'agent_reg_number', label: '登録番号（番号）' },
  { key: 'agent_office_name', label: '業務に従事する事務所名' },
  { key: 'agent_office_address', label: '事務所所在地' },
  { key: 'agent_office_tel', label: '事務所TEL' },
]
const PHRASES_KEY = 'juusetsu_phrases_v1'
const PHRASE_TYPES = ['土地', '戸建', 'マンション']
const PHRASE_LIMIT = 900
// 「Ⅲ その他の事項 １ 添付書類」の印刷済みの書類名（lib/juusetsu-excel-map.js の attachments.list.preset と同じ名前・同じ順）
// label は画面に出す名前、names は AI の答えと照らし合わせる名前
const ATTACHMENT_PRESETS = {
  '土地': [
    { label: '売買契約書（案）', names: ['売買契約書（案）'] },
    { label: '土地登記事項証明書', names: ['土地登記事項証明書'] },
    { label: '公図', names: ['公図'] },
    { label: '重要事項説明書説明資料', names: ['重要事項説明書説明資料'] },
  ],
  '戸建': [
    { label: '売買契約書（案）', names: ['売買契約書（案）'] },
    { label: '土地登記事項証明書', names: ['土地登記事項証明書'] },
    { label: '建物登記事項証明書', names: ['建物登記事項証明書'] },
    { label: '公図', names: ['公図'] },
    { label: '重要事項説明書説明資料', names: ['重要事項説明書説明資料'] },
  ],
  'マンション': [
    { label: '売買契約書（案）', names: ['売買契約書（案）'] },
    { label: '区分建物全部事項証明書', names: ['区分建物全部事項証明書', '建物登記事項証明書'] },
    { label: '管理規約', names: ['管理規約'] },
    { label: '使用細則', names: ['使用細則'] },
    { label: '重要事項説明書説明資料', names: ['重要事項説明書説明資料'] },
    { label: '管理組合総会議事録', names: ['管理組合総会議事録'] },
    { label: '修繕実施記録', names: ['修繕実施記録'] },
  ],
}
// 「その他の添付書類」の行の上限（Excel のその他の行の数）
const ATTACHMENT_EXTRA_LIMIT = { '土地': 12, '戸建': 11, 'マンション': 9 }
// 最初は ☑ を付けない印刷済みの書類
const ATTACHMENT_PRESET_OFF = '重要事項説明書説明資料'
// 「Ⅲ その他の事項」の初期文例。group は others（その他の事項）か special（売買契約特約条項）
const DEFAULT_PHRASES = [
  { id: 'others_1', group: 'others', title: '周辺環境', text: '本物件の周辺は第三者の所有地であり、将来、建物の建築等により、眺望・日照・通風などの周辺環境が変わる場合があります。', types: ['土地', '戸建', 'マンション'], on: true },
  { id: 'others_2', group: 'others', title: '法令の改正', text: '法令に基づく制限の内容は、本説明時点のものです。将来、法令の改正等により、制限が加わったり緩和されたりする場合があります。', types: ['土地', '戸建', 'マンション'], on: true },
  { id: 'others_3', group: 'others', title: '経年劣化', text: '本物件は中古物件のため、建物・設備には経年による劣化・傷・汚れ等があります。あらかじめご了承ください。', types: ['戸建', 'マンション'], on: true },
  { id: 'others_4', group: 'others', title: 'アスベスト', text: '本物件の建物にアスベストを含む建材が使われているかどうかは不明です。将来、解体や改修を行う際は関係法令に従った処理が必要となり、そのための費用がかかる場合があります。', types: ['戸建', 'マンション'], on: true },
  { id: 'others_5', group: 'others', title: '地中の埋設物', text: '本物件の地中にある上下水道管・ガス管等の埋設物の位置や状態は確認できていません。', types: ['土地', '戸建', 'マンション'], on: true },
  { id: 'others_6', group: 'others', title: '住宅用火災警報器', text: '消防法及び市町村の条例により、住宅には住宅用火災警報器の設置と維持が義務付けられています。', types: ['戸建', 'マンション'], on: true },
  { id: 'others_7', group: 'others', title: '税制', text: '税金の控除や軽減を受けるには、税務署等への申告が必要です。適用の条件や税額は個別に異なるため、税務署等に直接ご確認ください。', types: ['土地', '戸建', 'マンション'], on: true },
  { id: 'others_8', group: 'others', title: '管理組合の役員', text: '管理規約等により、将来、管理組合の役員等に選ばれる場合があります。', types: ['マンション'], on: true },
  { id: 'others_9', group: 'others', title: '結露', text: '気象条件や室内の換気の状況等により、結露が発生する場合があります。カビの発生を防ぐため、十分な換気を心がけてください。', types: ['戸建', 'マンション'], on: false },
  { id: 'special_1', group: 'special', title: '手付金の支払方法', text: '【手付金の支払方法】手付金は売主の指定する口座への振込みにより支払うものとし、振込手数料は買主の負担とします。', types: ['土地', '戸建', 'マンション'], on: true },
  { id: 'special_2', group: 'special', title: '現況有姿', text: '【現況有姿】本物件は現況有姿のまま引き渡すものとします。', types: ['土地', '戸建', 'マンション'], on: true },
  { id: 'special_3', group: 'special', title: '公簿売買', text: '【公簿売買】本物件は登記簿の面積による売買とし、実測面積との間に差があっても売買代金の精算は行いません。', types: ['土地', '戸建'], on: false },
  { id: 'special_4', group: 'special', title: '保有書類', text: '【保有書類】売主は、本物件に関して現に保有している書類のみを、引渡しと同時に買主に引き渡すものとします。', types: ['土地', '戸建', 'マンション'], on: true },
  { id: 'special_5', group: 'special', title: '抵当権等の抹消', text: '【抵当権等の抹消】売主は、本物件に設定されている抵当権等を買主から受け取る残代金で完済し、所有権移転登記と同時に抹消登記の申請を行うものとします。', types: ['土地', '戸建', 'マンション'], on: true },
  { id: 'special_6', group: 'special', title: '契約不適合責任の免責', text: '【契約不適合責任の免責】売主は、本物件の契約不適合について責任を負わないものとします。ただし、売主が知りながら告げなかった事実については、この限りではありません。', types: ['土地', '戸建', 'マンション'], on: false },
  { id: 'special_7', group: 'special', title: '司法書士の選任', text: '【司法書士の選任】本契約に関する登記手続は、買主の指定する司法書士に依頼するものとします。', types: ['土地', '戸建', 'マンション'], on: false },
]
const MAX_FILE_COUNT = 50
const MAX_IMAGE_EDGE = 2000
const PDF_CONVERT_THRESHOLD_BYTES = 1000000
const PAGE_IMAGE_EDGE = 1568
const PAGE_JPEG_QUALITY = 0.6
const PAGE_JPEG_QUALITY_LOW = 0.45
const PAGE_MAX_BYTES = 180000
// 参考重説だけの画像化の設定（書類の画像化には使わない）。
// スキャンした重説は文字が小さいため、画質を上げ、サイズによる画質の引き下げはしない
const REF_PAGE_JPEG_QUALITY = 0.8
// 幅が高さのこの倍率より大きいページ・画像は、見開き（2ページ分）とみなして左右に分ける
const REF_SPLIT_RATIO = 1.2

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      if (result.indexOf(',') === -1) {
        reject(new Error('書類の読み込みに失敗しました'))
        return
      }
      resolve(result)
    }
    reader.onerror = () => reject(new Error('書類の読み込みに失敗しました'))
    reader.readAsDataURL(file)
  })
}

// ファイルの中身の SHA-256 を16進の文字列で返す。計算できなければ null（重複ではないものとして扱うため）
function hashFileContent(file) {
  return Promise.resolve()
    .then(() => file.arrayBuffer())
    .then(buffer => crypto.subtle.digest('SHA-256', buffer))
    .then(digest => Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join(''))
    .catch(() => null)
}

// 追加済みの書類のハッシュ。初めて必要になったときに元のファイル（sourceFile）から計算し、sourceHash に覚えておく
function getEntryHash(entry) {
  if (typeof entry.sourceHash === 'string') return Promise.resolve(entry.sourceHash)
  if (!entry.sourceFile) return Promise.resolve(null)
  return hashFileContent(entry.sourceFile).then(hash => {
    if (hash) entry.sourceHash = hash
    return hash
  })
}

// base64 の文字列を、アップロードできる Blob に戻す
function base64ToBlob(base64, contentType) {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new Blob([bytes], { type: contentType })
}

// Storage のパス「{ユーザーID}/{uploadId}/{ランダムな英数字}.{拡張子}」を作る（ASCII のみ）。形式が決まらなければ null
const STORAGE_EXTENSIONS = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
function buildStoragePath(userId, uploadId, mediaType) {
  const ext = STORAGE_EXTENSIONS[mediaType]
  if (!ext || !userId || !uploadId) return null
  return userId + '/' + uploadId + '/' + crypto.randomUUID() + '.' + ext
}

function base64Part(dataUrl) {
  return dataUrl.slice(dataUrl.indexOf(',') + 1)
}

function isHeic(file) {
  const type = (file.type || '').toLowerCase()
  const name = (file.name || '').toLowerCase()
  return (
    type === 'image/heic' ||
    type === 'image/heif' ||
    name.endsWith('.heic') ||
    name.endsWith('.heif')
  )
}

// 中身の先頭12バイトで HEIC / HEIF かを見分ける（4〜7バイト目が「ftyp」、8〜11バイト目が次のどれか）。
// 名前が .jpg でも中身が HEIC の写真を拾うため。読めなければ HEIC ではないものとして扱う
const HEIC_BRANDS = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1']
function hasHeicSignature(file) {
  return Promise.resolve()
    .then(() => file.slice(0, 12).arrayBuffer())
    .then(buffer => {
      const bytes = new Uint8Array(buffer)
      if (bytes.length < 12) return false
      const ascii = (from, to) => String.fromCharCode.apply(null, Array.from(bytes.slice(from, to)))
      return ascii(4, 8) === 'ftyp' && HEIC_BRANDS.indexOf(ascii(8, 12)) !== -1
    })
    .catch(() => false)
}

// 形式（type）・拡張子で HEIC と分かればそれで決め、分からなければ中身の先頭で見分ける
function detectHeic(file) {
  if (isHeic(file)) return Promise.resolve(true)
  return hasHeicSignature(file)
}

const HEIC_JPEG_QUALITY = 0.92
// ブラウザ自身で開くときの長い辺の上限（iPhone の Safari は大きすぎる canvas を描けないため）。
// このあと processImage / processReferenceImage が今までどおり縮小する
const HEIC_NATIVE_MAX_EDGE = 4096

// ブラウザ自身で HEIC を開けるとき（Safari）は、そのまま JPEG の Blob にする。開けなければ失敗を返す
function convertHeicNatively(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      let width = img.naturalWidth || img.width
      let height = img.naturalHeight || img.height
      if (!width || !height) {
        reject(new Error('heic_native_failed'))
        return
      }
      const longEdge = width > height ? width : height
      if (longEdge > HEIC_NATIVE_MAX_EDGE) {
        const scale = HEIC_NATIVE_MAX_EDGE / longEdge
        width = Math.round(width * scale)
        height = Math.round(height * scale)
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(img, 0, 0, width, height)
      canvas.toBlob(blob => {
        if (blob) resolve(blob)
        else reject(new Error('heic_native_failed'))
      }, 'image/jpeg', HEIC_JPEG_QUALITY)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('heic_native_failed'))
    }
    img.src = url
  })
}

// ブラウザ自身で開けないとき（Chrome など）は heic-to で JPEG にする。
// heic-to は LGPL-3.0 のライブラリ。改変せずに npm のパッケージのまま使い、HEIC を変換するときだけ動的 import で読み込む。
// （Workspace の画面がふつうの import で使っているため、別の chunk にはならず本体のバンドルに含まれる）
function convertHeicWithLibrary(file) {
  return import('heic-to').then(mod => mod.heicTo({ blob: file, type: 'image/jpeg', quality: HEIC_JPEG_QUALITY }))
}

// HEIC / HEIF の写真を JPEG の File に変える（名前は元のまま）。まずブラウザ自身で試し、だめなら heic-to。
// 失敗したときは code が 'heic_convert' のエラーを返す（その1枚だけ外して名前を知らせるため）
function convertHeicToJpegFile(file) {
  return convertHeicNatively(file)
    .catch(() => convertHeicWithLibrary(file))
    .then(blob => {
      if (!blob || !blob.size) throw new Error('heic_empty')
      return new File([blob], file.name, { type: 'image/jpeg' })
    })
    .catch(() => {
      const err = new Error('写真を変換できませんでした')
      err.code = 'heic_convert'
      throw err
    })
}

// 画像は長辺2000pxまで縮小したうえでJPEGに変換する
function processImage(file) {
  return readAsDataUrl(file).then(dataUrl => new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      let width = img.width
      let height = img.height
      const longEdge = width > height ? width : height
      if (longEdge > MAX_IMAGE_EDGE) {
        const scale = MAX_IMAGE_EDGE / longEdge
        width = Math.round(width * scale)
        height = Math.round(height * scale)
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0, width, height)
      const out = canvas.toDataURL('image/jpeg', 0.92)
      const data = base64Part(out)
      resolve({
        name: file.name,
        data: data,
        mediaType: 'image/jpeg',
        bytes: Math.round(data.length * 0.75),
      })
    }
    img.onerror = () => reject(new Error('画像の読み込みに失敗しました'))
    img.src = dataUrl
  }))
}

function processPdf(file) {
  return readAsDataUrl(file).then(dataUrl => {
    const data = base64Part(dataUrl)
    return {
      name: file.name,
      data: data,
      mediaType: 'application/pdf',
      bytes: Math.round(data.length * 0.75),
    }
  })
}

// pdf.js がスキャン画像（JBIG2・JPEG2000 など）を読むための部品（wasm）の置き場所。
// public/assets/pdfjs-wasm/ に pdfjs-dist/wasm から必要なファイルをコピーしてある（pdfjs-dist を更新したらコピーし直す）。
// /assets/ の下は middleware の転送の対象外なので、juusetsu サブドメインでもそのまま読める。末尾の / は pdf.js の決まり
function pdfjsWasmUrl() {
  return window.location.origin + '/assets/pdfjs-wasm/'
}

// pdf.js は大きいので、必要になったときだけ読み込む
function loadPdfjs() {
  return Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]).then(([pdfjs, worker]) => {
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default
    return pdfjs
  })
}

// 大きなPDFは、ページごとにJPEG画像へ変換して送る
function processLargePdf(file) {
  return Promise.all([loadPdfjs(), file.arrayBuffer()])
    .then(([pdfjs, buffer]) => pdfjs.getDocument({ data: new Uint8Array(buffer), wasmUrl: pdfjsWasmUrl() }).promise)
    .then(doc => {
      const pages = []
      let totalBytes = 0
      let chain = Promise.resolve()
      for (let n = 1; n <= doc.numPages; n++) {
        chain = chain
          .then(() => doc.getPage(n))
          .then(page => {
            const base = page.getViewport({ scale: 1 })
            const longEdge = base.width > base.height ? base.width : base.height
            const viewport = page.getViewport({ scale: PAGE_IMAGE_EDGE / longEdge })
            const canvas = document.createElement('canvas')
            canvas.width = Math.round(viewport.width)
            canvas.height = Math.round(viewport.height)
            const ctx = canvas.getContext('2d')
            ctx.fillStyle = '#FFFFFF'
            ctx.fillRect(0, 0, canvas.width, canvas.height)
            return page.render({ canvas: canvas, viewport: viewport, background: '#FFFFFF' }).promise.then(() => {
              // 横倒しでスキャンされたページを縦向きに直す（重説・登記簿は縦長の書式のため、横長のページだけ左に90°回す）
              let source = canvas
              if (canvas.width > canvas.height) {
                const rotated = document.createElement('canvas')
                rotated.width = canvas.height
                rotated.height = canvas.width
                const rctx = rotated.getContext('2d')
                rctx.translate(0, rotated.height)
                rctx.rotate(-Math.PI / 2)
                rctx.drawImage(canvas, 0, 0)
                source = rotated
              }
              let data = base64Part(source.toDataURL('image/jpeg', PAGE_JPEG_QUALITY))
              if (Math.round(data.length * 0.75) > PAGE_MAX_BYTES) {
                data = base64Part(source.toDataURL('image/jpeg', PAGE_JPEG_QUALITY_LOW))
              }
              totalBytes = totalBytes + Math.round(data.length * 0.75)
              pages.push({ data: data, mediaType: 'image/jpeg' })
              page.cleanup()
            })
          })
      }
      return chain.then(() => {
        if (doc.loadingTask && typeof doc.loadingTask.destroy === 'function') {
          doc.loadingTask.destroy()
        } else if (typeof doc.destroy === 'function') {
          doc.destroy()
        }
        return {
          name: file.name,
          mediaType: 'application/pdf',
          data: '',
          pages: pages,
          bytes: totalBytes,
        }
      })
    })
    .catch((err) => {
      console.error('processLargePdf failed:', err)
      throw new Error('PDFの画像化に失敗しました。必要なページだけを保存し直して添付してください')
    })
}

// HEIC / HEIF の写真は JPEG に変えてから、今までの写真の処理（processImage）に渡す。
// onHeic は HEIC と分かったときに呼ぶ（画面に「写真を変換中...」を出すため）
function processFile(file, onHeic) {
  return detectHeic(file).then(heic => {
    if (heic) {
      if (typeof onHeic === 'function') onHeic()
      return convertHeicToJpegFile(file).then(processImage)
    }
    return processFileByType(file)
  })
}

function processFileByType(file) {
  const type = (file.type || '').toLowerCase()
  const name = (file.name || '').toLowerCase()
  if (type === 'application/pdf' || name.endsWith('.pdf')) {
    return file.size > PDF_CONVERT_THRESHOLD_BYTES ? processLargePdf(file) : processPdf(file)
  }
  if (type === 'image/jpeg' || type === 'image/png' || type === 'image/webp') {
    return processImage(file)
  }
  if (name.endsWith('.jpg') || name.endsWith('.jpeg') || name.endsWith('.png') || name.endsWith('.webp')) {
    return processImage(file)
  }
  return Promise.reject(new Error('対応していない形式のファイルです。PDFまたは画像（JPEG・PNG・WebP）を選択してください'))
}

// ---- 参考重説だけの画像化（書類の処理 processFile・processLargePdf・processImage は使わず、変えない） ----

// canvas を左右半分ずつの2枚の canvas に切り分ける（左 → 右の順）
function splitCanvasHalves(canvas) {
  const leftWidth = Math.floor(canvas.width / 2)
  const widths = [leftWidth, canvas.width - leftWidth]
  const offsets = [0, leftWidth]
  return widths.map((w, i) => {
    const half = document.createElement('canvas')
    half.width = w
    half.height = canvas.height
    const hctx = half.getContext('2d')
    hctx.fillStyle = '#FFFFFF'
    hctx.fillRect(0, 0, half.width, half.height)
    hctx.drawImage(canvas, offsets[i], 0, w, canvas.height, 0, 0, w, canvas.height)
    return half
  })
}

// 横長のページを縦向きに直す（書類の画像化と同じく左に90°回す）
function rotateToPortrait(canvas) {
  if (canvas.width <= canvas.height) return canvas
  const rotated = document.createElement('canvas')
  rotated.width = canvas.height
  rotated.height = canvas.width
  const rctx = rotated.getContext('2d')
  rctx.translate(0, rotated.height)
  rctx.rotate(-Math.PI / 2)
  rctx.drawImage(canvas, 0, 0)
  return rotated
}

// 見開きかどうかと、描画の倍率を決める。
// 見開きなら、分けた1枚（幅の半分 × 高さ）の長辺が PAGE_IMAGE_EDGE になる倍率にする（全体を縮めてから切らない）
function referenceLayout(width, height) {
  const split = width > height * REF_SPLIT_RATIO
  const halfWidth = width / 2
  const longEdge = split ? (halfWidth > height ? halfWidth : height) : (width > height ? width : height)
  return { split: split, scale: PAGE_IMAGE_EDGE / longEdge }
}

// 描画済みの canvas を、参考重説のページ画像（見開きなら左右2枚）にして pages に足す。label は名前の括弧内に使う
function pushReferencePages(canvas, split, labelBase, pages) {
  const canvases = split ? splitCanvasHalves(canvas) : [rotateToPortrait(canvas)]
  const suffixes = split ? ['左', '右'] : ['']
  let bytes = 0
  for (let i = 0; i < canvases.length; i++) {
    const data = base64Part(canvases[i].toDataURL('image/jpeg', REF_PAGE_JPEG_QUALITY))
    const suffix = suffixes[i]
    const label = suffix ? (labelBase ? labelBase + '・' + suffix : suffix) : labelBase
    pages.push({ data: data, mediaType: 'image/jpeg', label: label })
    bytes = bytes + Math.round(data.length * 0.75)
  }
  return bytes
}

// 参考重説の PDF は、大きさにかかわらずページごとの画像にする
function processReferencePdf(file) {
  return Promise.all([loadPdfjs(), file.arrayBuffer()])
    .then(([pdfjs, buffer]) => pdfjs.getDocument({ data: new Uint8Array(buffer), wasmUrl: pdfjsWasmUrl() }).promise)
    .then(doc => {
      const pages = []
      let totalBytes = 0
      let chain = Promise.resolve()
      for (let n = 1; n <= doc.numPages; n++) {
        chain = chain
          .then(() => doc.getPage(n))
          .then(page => {
            const base = page.getViewport({ scale: 1 })
            const layout = referenceLayout(base.width, base.height)
            const viewport = page.getViewport({ scale: layout.scale })
            const canvas = document.createElement('canvas')
            canvas.width = Math.round(viewport.width)
            canvas.height = Math.round(viewport.height)
            const ctx = canvas.getContext('2d')
            ctx.fillStyle = '#FFFFFF'
            ctx.fillRect(0, 0, canvas.width, canvas.height)
            return page.render({ canvas: canvas, viewport: viewport, background: '#FFFFFF' }).promise.then(() => {
              totalBytes = totalBytes + pushReferencePages(canvas, layout.split, n + 'ページ目', pages)
              page.cleanup()
            })
          })
      }
      return chain.then(() => {
        if (doc.loadingTask && typeof doc.loadingTask.destroy === 'function') {
          doc.loadingTask.destroy()
        } else if (typeof doc.destroy === 'function') {
          doc.destroy()
        }
        return {
          name: file.name,
          mediaType: 'application/pdf',
          data: '',
          pages: pages,
          bytes: totalBytes,
        }
      })
    })
    .catch((err) => {
      console.error('processReferencePdf failed:', err)
      throw new Error('PDFの画像化に失敗しました。必要なページだけを保存し直して添付してください')
    })
}

// 参考重説の画像：横長（見開き）なら左右2枚に分ける。そうでなければ書類と同じ processImage で1枚にする
function processReferenceImage(file) {
  return readAsDataUrl(file).then(dataUrl => new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const layout = referenceLayout(img.width, img.height)
      if (!layout.split) {
        processImage(file).then(resolve, reject)
        return
      }
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * layout.scale)
      canvas.height = Math.round(img.height * layout.scale)
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      const pages = []
      const bytes = pushReferencePages(canvas, true, '', pages)
      resolve({
        name: file.name,
        mediaType: 'image/jpeg',
        data: '',
        pages: pages,
        bytes: bytes,
      })
    }
    img.onerror = () => reject(new Error('画像の読み込みに失敗しました'))
    img.src = dataUrl
  }))
}

// 参考重説の変換。形式の判定とエラーは processFile と同じ（HEIC / HEIF は JPEG に変えてから processReferenceImage に渡す）
function processReferenceFile(file, onHeic) {
  return detectHeic(file).then(heic => {
    if (heic) {
      if (typeof onHeic === 'function') onHeic()
      return convertHeicToJpegFile(file).then(processReferenceImage)
    }
    return processReferenceFileByType(file)
  })
}

function processReferenceFileByType(file) {
  const type = (file.type || '').toLowerCase()
  const name = (file.name || '').toLowerCase()
  if (type === 'application/pdf' || name.endsWith('.pdf')) {
    return processReferencePdf(file)
  }
  if (type === 'image/jpeg' || type === 'image/png' || type === 'image/webp') {
    return processReferenceImage(file)
  }
  if (name.endsWith('.jpg') || name.endsWith('.jpeg') || name.endsWith('.png') || name.endsWith('.webp')) {
    return processReferenceImage(file)
  }
  return Promise.reject(new Error('対応していない形式のファイルです。PDFまたは画像（JPEG・PNG・WebP）を選択してください'))
}

// AIが返す value（'外' 'ア' 等）を画面表示用の label に読み替える。
// 一致する選択肢が無ければ value をそのまま返す。
function optionLabel(options, value) {
  if (!Array.isArray(options)) return value
  for (const o of options) {
    if (typeof o === 'string') {
      if (o === value) return o
    } else if (o && o.value === value) {
      return o.label || o.value
    }
  }
  return value
}

// サーバーが返す code に応じてメッセージと再ログイン要否を決める
function describeApiError(data) {
  const code = data ? data.code : ''
  if (code === 'no_token' || code === 'invalid_token') {
    const e = new Error('ログインの有効期限が切れました。再度ログインしてください')
    e.needLogin = true
    return e
  }
  if (code === 'limit_reached') {
    const used = data ? data.used : null
    const limit = data ? data.limit : null
    const suffix =
      typeof used === 'number' && typeof limit === 'number'
        ? `（${used}/${limit}回）`
        : ''
    return new Error('無料でお試しいただける回数の上限に達しました' + suffix)
  }
  if (code === 'unsupported_property_type') {
    return new Error((data && data.error) || '現在この機能は土地の売買・交換用の書式のみに対応しています')
  }
  return new Error((data && data.error) || 'ドラフト生成に失敗しました')
}

// 新しい流れ（URL に ?beta=1 が付いているときだけ）：サーバーで最後まで作り、進み具合を聞く間隔と、聞くのをやめるまでの上限
const SERVER_POLL_MS = 3000
const SERVER_MAX_WAIT_MS = 40 * 60 * 1000

// 新しい流れで受付に送る書類の一覧。generateDraft の中の encodeList と同じ中身（画像化したPDFはページごとに展開する）
function encodeDocListForServer(list) {
  const out = []
  for (const f of list) {
    if (Array.isArray(f.pages)) {
      f.pages.forEach((p, i) => {
        // 参考重説のページは label（例: 3ページ目・左）を使う。書類のページには label がない
        out.push({ name: f.name + '（' + (p.label ? p.label : (i + 1) + 'ページ目') + '）', path: p.path, mediaType: p.mediaType })
      })
    } else {
      out.push({ name: f.name, path: f.path, mediaType: f.mediaType })
    }
  }
  return out
}

// 新しい流れ：URL の run（開き直しに使う runId）を入れ替える。空なら外す。ほかの query と # はそのまま残す
function replaceRunInUrl(runIdValue) {
  try {
    const url = new URL(window.location.href)
    if (runIdValue) {
      if (url.searchParams.get('run') === runIdValue) return
      url.searchParams.set('run', runIdValue)
    } else {
      if (!url.searchParams.has('run')) return
      url.searchParams.delete('run')
    }
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
  } catch {
    // URL を書き換えられなくても生成は続ける
  }
}

// 新しい流れ：下書き画面のために足した履歴かどうかの印（history.state に入れる）
const DRAFT_HISTORY_KEY = 'prodocsDraft'

function isDraftHistoryEntry(state) {
  return !!(state && typeof state === 'object' && state[DRAFT_HISTORY_KEY] === true)
}

// 新しい流れ：下書き画面に移るときに、今と同じ URL で履歴を1つ足す（ブラウザの「戻る」で入力画面に戻れるように）
function pushDraftHistoryEntry() {
  try {
    const base = window.history.state && typeof window.history.state === 'object' ? window.history.state : {}
    window.history.pushState(Object.assign({}, base, { [DRAFT_HISTORY_KEY]: true }), '', window.location.pathname + window.location.search + window.location.hash)
  } catch {
    // 履歴に足せなくても下書き画面はそのまま使える
  }
}

// 新しい流れ：今の履歴から下書きの印を外す（読み込み直したページで、前のページの履歴と混ざらないように）
function clearDraftHistoryMark() {
  try {
    const next = Object.assign({}, window.history.state)
    delete next[DRAFT_HISTORY_KEY]
    window.history.replaceState(next, '', window.location.pathname + window.location.search + window.location.hash)
  } catch {
    // 印を外せなくても続ける
  }
}

// 新しい流れ：宅建士の手入力などを保存する表（juusetsu_edits）。edits の形が変わったら EDITS_VERSION を上げる
const EDITS_TABLE = 'juusetsu_edits'
const EDITS_VERSION = 1
// 変更が止まってから保存するまでの時間
const EDITS_SAVE_DELAY_MS = 2000

// 保存する書類の一覧。data・sourceFile（File）など大きいものは入れず、Storage の path と大きさ・ハッシュだけにする
function toSavedDocList(list) {
  return list.map(f => {
    const o = { name: f.name, mediaType: f.mediaType }
    if (Array.isArray(f.pages)) {
      o.pages = f.pages.map(p => (p.label ? { path: p.path, mediaType: p.mediaType, label: p.label } : { path: p.path, mediaType: p.mediaType }))
    } else {
      o.path = f.path
    }
    if (typeof f.bytes === 'number') o.bytes = f.bytes
    if (typeof f.sourceSize === 'number') o.sourceSize = f.sourceSize
    if (typeof f.sourceHash === 'string') o.sourceHash = f.sourceHash
    return o
  })
}

// 保存してあった書類の一覧を、画面の一覧の形に戻す。読めないときは null
function fromSavedDocList(list) {
  if (!Array.isArray(list)) return null
  const out = []
  for (const f of list) {
    if (!f || typeof f !== 'object' || typeof f.name !== 'string') continue
    // ページごとに画像化した PDF は、ページの側に mediaType を持つ（1つにまとめた側の mediaType は使わない）
    const entry = { name: f.name, mediaType: typeof f.mediaType === 'string' ? f.mediaType : undefined, data: '' }
    if (Array.isArray(f.pages)) {
      entry.pages = f.pages
        .filter(p => p && typeof p === 'object' && typeof p.path === 'string' && typeof p.mediaType === 'string')
        .map(p => (typeof p.label === 'string' && p.label !== '' ? { path: p.path, mediaType: p.mediaType, label: p.label } : { path: p.path, mediaType: p.mediaType }))
    } else if (typeof f.path === 'string' && typeof f.mediaType === 'string') {
      entry.path = f.path
    } else {
      continue
    }
    entry.bytes = typeof f.bytes === 'number' ? f.bytes : 0
    if (typeof f.sourceSize === 'number') entry.sourceSize = f.sourceSize
    if (typeof f.sourceHash === 'string') entry.sourceHash = f.sourceHash
    out.push(entry)
  }
  return out
}

// 新しい流れ：最近の生成の日時（日本時間、例：12/17 17:17）。読めなければ空
function formatJstShort(iso) {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return ''
  const d = new Date(t + 9 * 60 * 60 * 1000)
  const pad = (n) => (n < 10 ? '0' + n : String(n))
  return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes())
}

// 新しい流れ：最近の生成の状態の表示（完了／作成中 n/7／失敗／一部失敗＝失敗したグループがある完了）
function recentStatusLabel(run) {
  if (run.status === 'done') {
    return run.failedCount > 0 ? { label: '一部失敗', color: '#F59E0B' } : { label: '完了', color: '#10B981' }
  }
  if (run.status === 'failed') return { label: '失敗', color: '#EF4444' }
  return { label: '作成中 ' + run.groupsDone + '/' + run.groupsTotal, color: '#D4AF37' }
}

function formatMb(bytes) {
  return (bytes / 1000000).toFixed(1) + 'MB'
}

function formatChatText(text) {
  return text
    .replace(/^#{1,3}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/^[*-]\s/gm, '・')
    .replace(/\n{3,}/g, '\n\n')
}

export default function ProDocsPage() {
  const [screen, setScreen] = useState('input')
  const [address, setAddress] = useState('')
  const [propertyType, setPropertyType] = useState('')
  const [ageYears, setAgeYears] = useState('')
  const [pdfs, setPdfs] = useState([])
  // 参考重説（マンションのみ）。書類とは別に持ち、件数と合計サイズは書類と合わせて数える
  const [refPdfs, setRefPdfs] = useState([])
  // 参考重説の区分。'same_room'（同じ部屋の過去の重説）か 'other_room'（同じマンションの別の部屋の重説）
  const [referenceMode, setReferenceMode] = useState('other_room')
  const [logIndex, setLogIndex] = useState(0)
  const [draft, setDraft] = useState(null)
  const [activeItem, setActiveItem] = useState(0)
  const [chatMessages, setChatMessages] = useState([])
  const [chatInput, setChatInput] = useState('')
  const [chatLoading, setChatLoading] = useState(false)
  const [menuCollapsed, setMenuCollapsed] = useState(false)
  const [fileError, setFileError] = useState('')
  const [refFileError, setRefFileError] = useState('')
  // 参考重説を送った生成が終わったときに出す注意のモーダル（「確認しました」でだけ閉じる）
  const [referenceNoticeOpen, setReferenceNoticeOpen] = useState(false)
  const [apiError, setApiError] = useState('')
  const [regenLoading, setRegenLoading] = useState(false)
  const [regenError, setRegenError] = useState('')
  const [progressDone, setProgressDone] = useState(0)
  const [progressTotal, setProgressTotal] = useState(0)
  const [failedGroups, setFailedGroups] = useState([])
  // 自動でやり直している最中のグループの id（やり直していないときは空）
  const [retryingGroup, setRetryingGroup] = useState('')
  const [doneBannerClosed, setDoneBannerClosed] = useState(false)
  const [fileProcessing, setFileProcessing] = useState(false)
  // HEIC の写真を JPEG に変換している間だけ true（「写真を変換中...」の表示に使う）
  const [fileConverting, setFileConverting] = useState(false)
  const [user, setUser] = useState(null)
  const [authChecking, setAuthChecking] = useState(true)
  const [runId, setRunId] = useState('')
  // 書類のアップロード先のフォルダ。画面を開いたときと、入力画面から新しく生成を始めるときに作り直す
  const [uploadId, setUploadId] = useState(() => crypto.randomUUID())
  const [apiNeedLogin, setApiNeedLogin] = useState(false)
  const [regenNeedLogin, setRegenNeedLogin] = useState(false)
  // 新しい流れ（サーバーで最後まで作る）を使う。URL に ?beta=0 が付いているときだけ今の流れ（generateDraft）を使う。画面を開いたときに1回だけ決め、途中で変えない
  const [isBeta] = useState(() => new URLSearchParams(window.location.search).get('beta') !== '0')
  // 新しい流れで生成中か（生成中は書類を外せない）。今の流れでは常に false
  const [serverGenerating, setServerGenerating] = useState(false)
  // 新しい流れ：手入力などを保存してよい run（変わったら保存の useEffect を動かす）と、保存に失敗したか
  const [editsSaveRun, setEditsSaveRun] = useState('')
  const [editsSaveError, setEditsSaveError] = useState(false)
  // 新しい流れ：入力画面の「最近の生成」（null は読み込む前）と、読み込めなかったか
  const [recentRuns, setRecentRuns] = useState(null)
  const [recentError, setRecentError] = useState(false)
  // 新しい流れ：ブラウザの「戻る」用。今の画面と run、こちらから history.back() を呼んで popstate を待っているか
  const historyScreenRef = useRef(screen)
  const historyRunIdRef = useRef(runId)
  const historyBackPendingRef = useRef(false)
  const [templateFile, setTemplateFile] = useState(null)
  const [exportLoading, setExportLoading] = useState(false)
  const [exportError, setExportError] = useState('')
  const [exportNeedLogin, setExportNeedLogin] = useState(false)
  const [exportResult, setExportResult] = useState(null)
  // 宅建士の手入力。draft とは別に持ち、作り直しで消えないようにする
  // 形式: { カテゴリkey: { フィールドkey: 文字列 } }
  const [manualEdits, setManualEdits] = useState({})
  // 宅建士が一度でも修正した項目（見た目の色分けだけに使う。転記・保存には使わない）
  // 形式: { カテゴリkey: { フィールドkey: true } }。空にしても true のまま
  const [touchedFields, setTouchedFields] = useState({})
  // 表紙の情報（転記用）。売主の住所・氏名は null の間は AI ドラフトの値を使う
  const [coverExplainDate, setCoverExplainDate] = useState('')
  const [coverBuyerName, setCoverBuyerName] = useState('')
  const [coverDealType, setCoverDealType] = useState('媒介')
  const [coverBuildingKind, setCoverBuildingKind] = useState('土地付建物')
  const [coverSellerAddress, setCoverSellerAddress] = useState(null)
  const [coverSellerName, setCoverSellerName] = useState(null)
  // 添付書類（転記用）。null の間は AI の答えから作り、宅建士が一度でも操作したらその内容を保持する
  // 形式: { preset: { 書類名label: true/false }, extra: [{ id, name, on }] }
  const [attachmentEdits, setAttachmentEdits] = useState(null)
  // 自社情報（宅建業者・宅建士）。localStorage に保存して次回読み込む
  const [companyProfile, setCompanyProfile] = useState({})
  const [companyOpen, setCompanyOpen] = useState(false)
  const [companySaveMessage, setCompanySaveMessage] = useState('')
  // 表紙の「説明をする宅建士」（companyProfile.agents の番号）
  const [selectedAgentIndex, setSelectedAgentIndex] = useState(0)
  // 「Ⅲ その他の事項」の文例集。localStorage に保存して次回読み込む
  const [phrases, setPhrases] = useState(() => DEFAULT_PHRASES.map(p => Object.assign({}, p, { types: p.types.slice() })))
  const [phrasesOpen, setPhrasesOpen] = useState(false)
  const [editingPhraseId, setEditingPhraseId] = useState(null)
  const [phrasesMessage, setPhrasesMessage] = useState('')
  const [phrasesResetConfirm, setPhrasesResetConfirm] = useState(false)

  const fileInputRef = useRef(null)
  const addFileInputRef = useRef(null)
  const refFileInputRef = useRef(null)
  const regenFileInputRef = useRef(null)
  const templateInputRef = useRef(null)
  const chatEndRef = useRef(null)
  const apiCalledRef = useRef(false)
  // 新しい流れ：最後に始めた生成の番号、今聞いている流れ（stop で止める）、画面が出ているか
  const serverRunSeqRef = useRef(0)
  const serverPollRef = useRef(null)
  const serverMountedRef = useRef(true)
  // 新しい流れ：宅建士の手入力などの保存。
  // 保存してよい run（受付が 202／409 を返した run、開き直しでは juusetsu_edits を読み終わった run）だけに保存する
  const editsSaveRunRef = useRef('')
  // まだ保存していない最新の内容（run ごと）、保存し終わった内容（run ごと・同じなら保存しない）
  const editsQueueRef = useRef({})
  const editsSavedJsonRef = useRef({})
  const editsTimerRef = useRef(null)
  const editsSavingRef = useRef(false)
  // 読み込み中か、読み込みに失敗した run（読み終わるまで保存しない）
  const editsLoadRef = useRef('')
  const editsLoadFailedRef = useRef('')
  // 読み込んだ直後の1回は保存しない run（読み込んだ内容をそのまま書き戻さないため）
  const editsSkipRef = useRef('')
  // 今の画面の runId（読み込みが終わったときに、別の生成に替わっていないかを見る）
  const editsCurrentRunRef = useRef('')

  const logs = ['書類受付中...', '登記簿解析中...', '管理規約解析中...', '用途地域確認中...', 'ハザード情報取得中...', 'ドラフト生成中...']

  // 物件種別に該当するカテゴリだけを GROUPS の定義順に並べる
  const menuItems = []
  for (const g of GROUPS) {
    for (const c of g.categories) {
      if (c.appliesTo.indexOf(propertyType) !== -1) {
        menuItems.push(c)
      }
    }
  }

  useEffect(() => {
    let mounted = true
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      const session = data ? data.session : null
      setUser(session ? session.user : null)
      setAuthChecking(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return
      setUser(session ? session.user : null)
      setAuthChecking(false)
    })
    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  // 保存済みの文例を読み込む（保存データがなければ初期文例のまま）
  useEffect(() => {
    try {
      const raw = localStorage.getItem(PHRASES_KEY)
      if (raw) {
        const saved = JSON.parse(raw)
        if (saved && Array.isArray(saved.phrases)) {
          const list = saved.phrases.filter(p => p && typeof p === 'object' && typeof p.id === 'string')
          setPhrases(list.map(p => ({
            id: p.id,
            group: p.group === 'special' ? 'special' : 'others',
            title: typeof p.title === 'string' ? p.title : '',
            text: typeof p.text === 'string' ? p.text : '',
            types: Array.isArray(p.types) ? p.types.filter(t => PHRASE_TYPES.indexOf(t) !== -1) : [],
            on: p.on === true,
          })))
        }
      }
    } catch (e) { }
  }, [])

  // 保存済みの自社情報を読み込む
  useEffect(() => {
    try {
      const raw = localStorage.getItem(COMPANY_PROFILE_KEY)
      if (raw) {
        const saved = JSON.parse(raw)
        if (saved && typeof saved === 'object') {
          const profile = Object.assign({}, saved)
          // 従来の形式（宅建士1人分の項目を直接持つ）は agents の1人目に移す
          if (!Array.isArray(profile.agents)) {
            const legacy = {}
            let hasLegacy = false
            for (const f of AGENT_FIELDS) {
              if (typeof profile[f.key] === 'string' && profile[f.key] !== '') {
                legacy[f.key] = profile[f.key]
                hasLegacy = true
              }
              delete profile[f.key]
            }
            profile.agents = hasLegacy ? [legacy] : []
          }
          const selected = Number(profile.selected_agent)
          delete profile.selected_agent
          setCompanyProfile(profile)
          if (Number.isInteger(selected) && selected >= 0 && selected < profile.agents.length) {
            setSelectedAgentIndex(selected)
          }
        }
      }
    } catch (e) { }
  }, [])

  // 初回生成とドラフト画面からの再生成で共通利用する。
  // g1 から g5 まで必ず直列で呼ぶ（並列にするとプロンプトキャッシュが効かずコストが跳ねる）。
  const generateDraft = (onFirstGroupDone) => {
    // 1回の生成（g1〜g5）は同じ runId を使い、無料枠の消費を1回分にする
    const currentRunId = runId || crypto.randomUUID()
    if (currentRunId !== runId) setRunId(currentRunId)

    setProgressTotal(GROUPS.length)
    setProgressDone(0)
    setFailedGroups([])
    setRetryingGroup('')
    setDoneBannerClosed(false)
    const confidences = []

    // AIの返事の本文を JSON として読む。```json の囲みを外して読めないときだけ、
    // 本文の最初の「{」から最後の「}」までを取り出して読み直す。それでも読めなければ最初の失敗をそのまま投げる
    const parseDraftText = (text) => {
      const clean = text.replace(/```json|```/g, '').trim()
      try {
        return JSON.parse(clean)
      } catch (firstErr) {
        const start = text.indexOf('{')
        const end = text.lastIndexOf('}')
        if (start === -1 || end <= start) throw firstErr
        try {
          return JSON.parse(text.slice(start, end + 1))
        } catch (secondErr) {
          throw firstErr
        }
      }
    }

    const runGroup = (groupId, encoded) => {
      // 有効期限切れを避けるため、呼び出し直前に毎回セッションを取り直す
      return supabase.auth.getSession()
      .then(({ data }) => {
        const session = data ? data.session : null
        const token = session ? session.access_token : ''
        if (!token) {
          const e = new Error('ログインの有効期限が切れました。再度ログインしてください')
          e.needLogin = true
          throw e
        }
        return fetch('/api/pro-docs-draft', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + token,
          },
          body: JSON.stringify(
            referenceEncoded.length > 0
              ? { address, propertyType, ageYears, pdfs: [], files: encoded, group: groupId, runId: currentRunId, referenceFiles: referenceEncoded, referenceMode: referenceMode }
              : { address, propertyType, ageYears, pdfs: [], files: encoded, group: groupId, runId: currentRunId }
          )
        })
          .catch(err => {
            // 通信そのものの失敗（Failed to fetch など）。エラーはそのまま投げ、種類だけ印を付ける
            if (err && typeof err === 'object') {
              err.kind = 'network'
              throw err
            }
            const e = new Error('ドラフト生成に失敗しました')
            e.kind = 'network'
            throw e
          })
      })
      .then(r => r.json().catch(() => ({})).then(data => {
        if (!r.ok) {
          const e = describeApiError(data)
          e.kind = 'http'
          e.status = r.status
          e.code = data ? data.code : ''
          e.stopReason = data && data.stop_reason ? data.stop_reason : (e.code === 'max_tokens' ? 'max_tokens' : '')
          throw e
        }
        return data
      }))
      .then(data => {
        // 対象カテゴリが無いグループはサーバーがスキップを返す
        if (data.skipped === true) return
        const text = data.text || ''
        let parsed
        try {
          parsed = parseDraftText(text)
        } catch (err) {
          // 本文が空、または JSON として読めない。エラーはそのまま投げ、原因を出すための情報を付ける
          err.kind = text.trim() === '' ? 'empty' : 'parse'
          err.status = 200
          err.stopReason = data.stop_reason || ''
          err.rawText = text
          throw err
        }
        if (parsed.meta && typeof parsed.meta.confidence === 'number') {
          confidences.push(parsed.meta.confidence)
        }
        const merged = {}
        for (const k of Object.keys(parsed)) {
          if (k !== 'meta') merged[k] = parsed[k]
        }
        let avg = 0
        if (confidences.length > 0) {
          let sum = 0
          for (const c of confidences) {
            sum = sum + c
          }
          avg = Math.round(sum / confidences.length)
        }
        const warnings = (parsed.meta && parsed.meta.warnings) || []
        // 返ってきたキーだけを上書きし、既に埋まったカテゴリは保持する
        setDraft(prev => Object.assign({}, prev || {}, merged, {
          meta: { confidence: avg, warnings: warnings },
        }))
      })
    }

    // グループの失敗の原因を console に残す（画面には出さない）
    const logGroupFailure = (groupId, err, note) => {
      const raw = err && typeof err.rawText === 'string' ? err.rawText : ''
      console.error('[pro-docs-draft] グループの生成に失敗しました', {
        group: groupId,
        note: note,
        status: err && err.status ? err.status : null,
        kind: err && err.kind ? err.kind : 'unknown',
        code: err && err.code ? err.code : null,
        stop_reason: err && err.stopReason ? err.stopReason : null,
        message: err && err.message ? err.message : String(err),
        text_head: raw.slice(0, 300),
        text_tail: raw.length > 300 ? raw.slice(-300) : '',
      })
    }

    // 自動のやり直しの待ち時間（1回目2秒、2回目8秒）。長さがそのまま最大のやり直し回数になる
    const RETRY_WAITS = [2000, 8000]
    const RETRY_HTTP_STATUSES = [429, 500, 503, 529]

    // g2 以降のグループを、失敗したら決まった回数までその場で呼び直す。
    // 書類・runId は runGroup が最初と同じものを使う。次のグループに進む前に、順番の流れの中で呼び直す
    const runGroupWithRetry = (groupId, encoded) => {
      let attempt = 0
      let maxTokensRetried = 0
      const tryOnce = () => runGroup(groupId, encoded).catch(err => {
        let retry = false
        if (attempt < RETRY_WAITS.length && err && !err.needLogin) {
          if (err.kind === 'parse' || err.kind === 'empty' || err.kind === 'network') {
            retry = true
          } else if (err.kind === 'http' && RETRY_HTTP_STATUSES.indexOf(err.status) !== -1) {
            retry = true
          } else if (err.kind === 'http' && err.status === 502 && err.code === 'max_tokens' && maxTokensRetried < 1) {
            // 返事が途中で切れたときは、同じ指示だとまた切れやすいため1回まで
            maxTokensRetried = maxTokensRetried + 1
            retry = true
          }
        }
        if (!retry) {
          logGroupFailure(groupId, err, attempt > 0 ? 'やり直し' + attempt + '回の後も失敗' : '失敗（やり直しの対象外）')
          throw err
        }
        const wait = RETRY_WAITS[attempt]
        attempt = attempt + 1
        logGroupFailure(groupId, err, wait / 1000 + '秒後にやり直します（' + attempt + '回目）')
        setRetryingGroup(groupId)
        return new Promise(resolve => setTimeout(resolve, wait)).then(tryOnce)
      })
      return tryOnce().then(
        result => {
          setRetryingGroup('')
          return result
        },
        err => {
          setRetryingGroup('')
          throw err
        }
      )
    }

    // 書類は追加したときに Storage へアップロード済みなので、置き場所（path）だけを送る
    // 画像化したPDFはページごとに展開する
    const encodeList = (list) => {
      const out = []
      for (const f of list) {
        if (Array.isArray(f.pages)) {
          f.pages.forEach((p, i) => {
            // 参考重説のページは label（例: 3ページ目・左）を使う。書類のページには label がない
            out.push({ name: f.name + '（' + (p.label ? p.label : (i + 1) + 'ページ目') + '）', path: p.path, mediaType: p.mediaType })
          })
        } else {
          out.push({ name: f.name, path: f.path, mediaType: f.mediaType })
        }
      }
      return out
    }
    const encoded = encodeList(pdfs)
    // 参考重説はマンションのときだけ送る。送らないときは body を今までとまったく同じにする
    const referenceEncoded = propertyType === 'マンション' && refPdfs.length > 0 ? encodeList(refPdfs) : []

    return Promise.resolve().then(() => {
      let chain = Promise.resolve()
      GROUPS.forEach((g, index) => {
        chain = chain.then(() =>
          // g1 は今までどおりやり直さない（失敗は全体の失敗）。g2 以降は失敗したら自動でやり直す
          (index === 0 ? runGroup(g.id, encoded) : runGroupWithRetry(g.id, encoded))
            .then(() => {
              setProgressDone(index + 1)
              if (index === 0 && onFirstGroupDone) onFirstGroupDone()
            })
            .catch(err => {
              // 先頭グループの失敗は全体の失敗として扱う（画面遷移の判断に使う）
              if (index === 0) {
                logGroupFailure(g.id, err, '先頭グループの失敗（やり直さない）')
                throw err
              }
              setFailedGroups(prev => prev.concat([g.id]))
              setProgressDone(index + 1)
            })
        )
      })
      // 全グループが終わったら、参考重説を送った回だけ注意のモーダルを出す（先頭グループの失敗で止まったときは出さない）
      return chain.then(() => {
        if (referenceEncoded.length > 0) setReferenceNoticeOpen(true)
      })
    })
  }

  // 新しい流れで使う、呼び出し直前のログインの鍵（有効期限切れを避けるため、毎回セッションを取り直す）
  const getServerToken = () => supabase.auth.getSession().then(({ data }) => {
    const session = data ? data.session : null
    const token = session ? session.access_token : ''
    if (!token) {
      const e = new Error('ログインの有効期限が切れました。再度ログインしてください')
      e.needLogin = true
      throw e
    }
    return token
  })

  // 新しい流れ：runId の生成の進み具合（/api/pro-docs-status）を聞き、画面の state に写す。
  // Promise を返す／g1 が終わったら onFirstGroupDone を呼ぶ／g1 が失敗したら Error で失敗を返す／全部終わったら完了する。
  // opts.start があれば、先に受付に頼む（生成・作り直し）。開き直しでは opts.start を渡さないので、受付は1回も呼ばない。
  // opts.clearDraft が true なら下書きを空から始める。opts.referenceSent が true なら、完了したときに参考重説のお知らせを出す。
  // opts.onFirstStatus があれば、最初の返事で1回だけ呼び、その戻り値で参考重説のお知らせを出すかを決め直す（開き直し用）
  const followServerRun = (currentRunId, onFirstGroupDone, opts) => {
    const options = opts || {}

    // 前の生成の聞き方は止める（最後に始めた生成だけが画面を変える）
    if (serverPollRef.current) serverPollRef.current.stop()
    serverRunSeqRef.current = serverRunSeqRef.current + 1
    const seq = serverRunSeqRef.current
    const isCurrent = () => serverMountedRef.current && serverRunSeqRef.current === seq

    setProgressTotal(GROUPS.length)
    setProgressDone(0)
    setFailedGroups([])
    setRetryingGroup('')
    setDoneBannerClosed(false)
    if (options.clearDraft === true) setDraft(null)
    setServerGenerating(true)

    let referenceSent = options.referenceSent === true

    return new Promise((resolve, reject) => {
      let settled = false
      let started = false
      let inFlight = false
      let timer = null
      let firstDone = false
      let firstStatusSeen = false
      let lastKey = ''
      let lastGroupsDone = []
      let lastFailed = []
      const startedAt = Date.now()

      const onWake = () => {
        // スリープからの復帰・通信の回復では、待たずにすぐ1回聞く（聞いている最中なら聞かない）
        if (settled || !started || inFlight) return
        if (document.hidden) return
        if (timer) {
          clearTimeout(timer)
          timer = null
        }
        pollOnce()
      }
      const finish = (err) => {
        if (settled) return
        settled = true
        if (timer) {
          clearTimeout(timer)
          timer = null
        }
        document.removeEventListener('visibilitychange', onWake)
        window.removeEventListener('online', onWake)
        if (serverPollRef.current === handle) serverPollRef.current = null
        // 止められた（後の生成に替わった・画面を離れた）ときは、画面を変えずに静かに終える
        if (!isCurrent()) {
          resolve()
          return
        }
        setServerGenerating(false)
        if (err) reject(err)
        else resolve()
      }
      const handle = { stop: () => finish(null) }
      serverPollRef.current = handle
      document.addEventListener('visibilitychange', onWake)
      window.addEventListener('online', onWake)

      const schedule = () => {
        if (settled) return
        if (timer) clearTimeout(timer)
        timer = setTimeout(() => {
          timer = null
          pollOnce()
        }, SERVER_POLL_MS)
      }

      // g1 の後で続けられなくなったときは、まだ終わっていないグループを失敗にして完了とする（下書き画面のまま）
      const completeWithRest = (groupsDone, failed) => {
        const rest = GROUPS.map(g => g.id).filter(id => groupsDone.indexOf(id) === -1 && failed.indexOf(id) === -1)
        setFailedGroups(failed.concat(rest))
        setProgressDone(GROUPS.length)
        if (referenceSent) setReferenceNoticeOpen(true)
        finish(null)
      }
      // 続けられなくなったとき：g1 の前なら全体の失敗、g1 の後なら残りを失敗にして完了
      const stopWith = (err) => {
        if (!firstDone) {
          finish(err)
          return
        }
        if (err && err.needLogin) {
          setRegenError(err.message)
          setRegenNeedLogin(true)
        }
        completeWithRest(lastGroupsDone, lastFailed)
      }

      const applyStatus = (data) => {
        // 最初の返事で1回だけ、開き直し用の処理（住所などを戻す）を呼ぶ
        if (!firstStatusSeen) {
          firstStatusSeen = true
          if (options.onFirstStatus) referenceSent = options.onFirstStatus(data) === true
        }
        const groupsDone = Array.isArray(data.groups_done) ? data.groups_done : []
        const failed = Array.isArray(data.failed_groups) ? data.failed_groups : []
        const g1Done = groupsDone.indexOf(GROUPS[0].id) !== -1
        lastGroupsDone = groupsDone
        lastFailed = failed
        // サーバーは下書きを groups_done・failed_groups と同じ書き込みで保存するので、この2つが変わったときだけ写す
        const key = JSON.stringify([groupsDone, failed])
        if (key !== lastKey) {
          lastKey = key
          // サーバーが今の流れと同じ方法で足し合わせた下書きを、そのまま使う（手入力は manualEdits にあるので消えない）
          if (g1Done && data.draft) setDraft(data.draft)
          setFailedGroups(failed)
          setProgressDone(groupsDone.length)
        }
        if (g1Done && !firstDone) {
          firstDone = true
          if (onFirstGroupDone) onFirstGroupDone()
        }
        if (data.status === 'done') {
          if (referenceSent) setReferenceNoticeOpen(true)
          finish(null)
          return
        }
        if (data.status === 'failed') {
          if (!g1Done) {
            // 先頭グループの失敗は全体の失敗（今の流れと同じく、入力画面に戻してエラーを出す）
            const message = data.error && typeof data.error.message === 'string' && data.error.message !== '' ? data.error.message : 'ドラフト生成に失敗しました'
            finish(new Error(message))
            return
          }
          // g1 の後で止まったときは、まだ終わっていないグループを失敗にして完了とする
          completeWithRest(groupsDone, failed)
          return
        }
        schedule()
      }

      const pollOnce = () => {
        if (settled || inFlight) return
        if (!isCurrent()) {
          finish(null)
          return
        }
        if (Date.now() - startedAt > SERVER_MAX_WAIT_MS) {
          stopWith(new Error('ドラフト生成に失敗しました'))
          return
        }
        inFlight = true
        getServerToken()
          .then(token => {
            // 鍵を取っている間に止められた（後の生成に替わった・画面を離れた）ときは、もう聞かない
            if (settled) return null
            return fetch('/api/pro-docs-status?runId=' + encodeURIComponent(currentRunId), {
              method: 'GET',
              headers: { Authorization: 'Bearer ' + token },
              cache: 'no-store',
            }).then(r => r.json().catch(() => ({})).then(data => ({ r: r, data: data })))
          })
          .then(res => {
            inFlight = false
            if (settled || !res) return
            const r = res.r
            const data = res.data
            if (r.status === 401) {
              stopWith(describeApiError(data))
              return
            }
            if (r.status === 404) {
              // 見つからない（他人の runId を含む）。開き直しでは notFound を見て「前回の下書きが見つかりませんでした」を出す
              const e = new Error('ドラフト生成に失敗しました')
              e.notFound = true
              stopWith(e)
              return
            }
            // 一時的な失敗（500 など）は、次の回で聞き直す
            if (!r.ok) {
              schedule()
              return
            }
            applyStatus(data || {})
          }, err => {
            inFlight = false
            if (settled) return
            if (err && err.needLogin) {
              stopWith(err)
              return
            }
            // 通信の失敗は、次の回で聞き直す
            schedule()
          })
      }

      if (!options.start) {
        // 開き直し：受付は呼ばずに、すぐ進み具合を聞く
        started = true
        pollOnce()
        return
      }

      getServerToken()
        .then(token => options.start(token))
        .then(r => r.json().catch(() => ({})).then(data => {
          if (settled) return
          // 202 は受付済み。409 already_running は同じ runId がまだ動いているので、エラーにせずその進み具合を聞く
          if (r.status === 202 || (r.status === 409 && data && data.code === 'already_running')) {
            started = true
            // 再読み込みしても開き直せるように、URL に run を入れる（ほかの query はそのまま）
            replaceRunInUrl(currentRunId)
            // 受付に行ができたので、手入力などをこの run に保存してよいことにする
            openEditsSave(currentRunId)
            schedule()
            return
          }
          finish(describeApiError(data))
        }))
        .catch(err => {
          if (settled) return
          finish(err instanceof Error ? err : new Error('ドラフト生成に失敗しました'))
        })
    })
  }

  // 新しい流れ（?beta=0 が付いていないとき）。generateDraft と同じ約束で動く：
  // Promise を返す／g1 が終わったら onFirstGroupDone を呼ぶ／g1 が失敗したら Error で失敗を返す／全部終わったら完了する。
  // 受付（/api/pro-docs-start）に頼むとサーバーが最後まで作るので、画面は followServerRun で進み具合を聞いて同じ state に写す。
  // opts.fresh が true（入力画面からの新しい生成）のときは下書きを空から始める
  const generateDraftServer = (onFirstGroupDone, opts) => {
    const fresh = !!(opts && opts.fresh === true)
    const currentRunId = runId || crypto.randomUUID()
    if (currentRunId !== runId) setRunId(currentRunId)

    const encoded = encodeDocListForServer(pdfs)
    // 参考重説はマンションのときだけ送る。送らないときは今の流れの g1 と同じ中身（group を除く）にする
    const referenceEncoded = propertyType === 'マンション' && refPdfs.length > 0 ? encodeDocListForServer(refPdfs) : []
    const startBody = referenceEncoded.length > 0
      ? { address, propertyType, ageYears, pdfs: [], files: encoded, runId: currentRunId, referenceFiles: referenceEncoded, referenceMode: referenceMode }
      : { address, propertyType, ageYears, pdfs: [], files: encoded, runId: currentRunId }

    return followServerRun(currentRunId, onFirstGroupDone, {
      clearDraft: fresh,
      referenceSent: referenceEncoded.length > 0,
      start: (token) => fetch('/api/pro-docs-start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token,
        },
        body: JSON.stringify(startBody),
      }),
    })
  }

  // 生成の入口。?beta=1 のときだけ新しい流れを使い、それ以外は今の generateDraft をそのまま呼ぶ
  const runGenerate = isBeta ? generateDraftServer : generateDraft

  // 新しい流れ：画面を離れたら聞くのをやめ、タイマーと登録を消す（StrictMode の付け直しでも、付け直したときに戻す）
  useEffect(() => {
    serverMountedRef.current = true
    return () => {
      serverMountedRef.current = false
      if (serverPollRef.current) serverPollRef.current.stop()
    }
  }, [])

  // 開き直し：最初の返事の request から、住所・物件種別・築年数・参考重説の区分・書類の一覧を戻す。
  // 書類はページごとにばらした形 { name, path, mediaType } のまま戻す（作り直しで受付に送る中身が前の生成と同じになる）。
  // bytes は、合計サイズの計算が NaN にならないように 0 を入れる（受付には送らない）。
  // 戻り値：まだ完了していない生成で、参考重説を送っていたか（完了したときに参考重説のお知らせを出すか）
  const restoreFromStatus = (data) => {
    const req = data && data.request && typeof data.request === 'object' ? data.request : {}
    const toEntries = (list) => (Array.isArray(list) ? list : [])
      .filter(f => f && typeof f === 'object')
      .map(f => ({ name: f.name, path: f.path, mediaType: f.mediaType, bytes: 0 }))
    const files = toEntries(req.files)
    const refs = toEntries(req.referenceFiles)
    setAddress(typeof req.address === 'string' ? req.address : '')
    setPropertyType(typeof req.propertyType === 'string' ? req.propertyType : '')
    setAgeYears(typeof req.ageYears === 'string' || typeof req.ageYears === 'number' ? req.ageYears : '')
    setPdfs(files)
    setRefPdfs(refs)
    // 参考重説がないときは、区分は初期値のまま
    if (refs.length > 0 && (req.referenceMode === 'same_room' || req.referenceMode === 'other_room')) setReferenceMode(req.referenceMode)
    return refs.length > 0 && data.status !== 'done' && data.status !== 'failed'
  }

  // 新しい流れ：juusetsu_edits に保存する中身（チャット・Excel のひな形・書き出しの結果・自社情報・文例集は入れない）
  const buildEditsPayload = () => ({
    version: EDITS_VERSION,
    manualEdits: manualEdits,
    touchedFields: touchedFields,
    cover: {
      explainDate: coverExplainDate,
      buyerName: coverBuyerName,
      dealType: coverDealType,
      buildingKind: coverBuildingKind,
      sellerAddress: coverSellerAddress,
      sellerName: coverSellerName,
    },
    attachmentEdits: attachmentEdits,
    pdfs: toSavedDocList(pdfs),
    refPdfs: toSavedDocList(refPdfs),
  })

  // 待っている内容を1件ずつ保存する（同時に2回は保存しない。保存中に来た変更は、終わってから続けて保存する）
  const processEditsQueue = () => {
    if (editsSavingRef.current) return
    const ids = Object.keys(editsQueueRef.current)
    if (ids.length === 0) return
    const id = ids[0]
    const snap = editsQueueRef.current[id]
    delete editsQueueRef.current[id]
    const json = JSON.stringify(snap)
    if (editsSavedJsonRef.current[id] === json) {
      processEditsQueue()
      return
    }
    editsSavingRef.current = true
    let failed = false
    supabase.auth.getSession()
      .then(({ data }) => {
        const session = data ? data.session : null
        const userId = session && session.user ? session.user.id : ''
        if (!userId) throw new Error('no_session')
        return supabase.from(EDITS_TABLE).upsert(
          { run_id: id, user_id: userId, edits: snap, updated_at: new Date().toISOString() },
          { onConflict: 'run_id' }
        )
      })
      .then(res => {
        if (res && res.error) throw res.error
        editsSavedJsonRef.current[id] = json
        if (serverMountedRef.current) setEditsSaveError(false)
      })
      .catch(() => {
        // 失敗したら表示を出し、次の変更（か画面が隠れたとき）にもう一度保存する。新しい内容が待っていれば、そちらを保存する
        failed = true
        if (!editsQueueRef.current[id]) editsQueueRef.current[id] = snap
        if (serverMountedRef.current) setEditsSaveError(true)
      })
      .then(() => {
        editsSavingRef.current = false
        if (!failed) processEditsQueue()
      })
  }

  // 変更が止まってから2秒後に保存する
  const scheduleEditsSave = () => {
    if (editsTimerRef.current) clearTimeout(editsTimerRef.current)
    editsTimerRef.current = setTimeout(() => {
      editsTimerRef.current = null
      processEditsQueue()
    }, EDITS_SAVE_DELAY_MS)
  }

  // 待たずにすぐ保存する（画面が隠れたとき・pagehide・画面を離れたとき）
  const flushEditsSave = () => {
    if (editsTimerRef.current) {
      clearTimeout(editsTimerRef.current)
      editsTimerRef.current = null
    }
    processEditsQueue()
  }

  // 受付が 202／409 を返して runId が決まったら、その run に保存してよいことにする（開き直しで読み込み中・読み込みに失敗した run は除く）
  const openEditsSave = (id) => {
    if (!id || editsLoadRef.current === id) return
    editsSaveRunRef.current = id
    setEditsSaveRun(id)
  }

  // 保存してあった edits を画面の state に戻す（形の版が違うときは戻さない）
  const applySavedEdits = (saved) => {
    const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
    if (!isObj(saved) || saved.version !== EDITS_VERSION) return
    if (isObj(saved.manualEdits)) setManualEdits(saved.manualEdits)
    if (isObj(saved.touchedFields)) setTouchedFields(saved.touchedFields)
    if (isObj(saved.cover)) {
      const c = saved.cover
      setCoverExplainDate(typeof c.explainDate === 'string' ? c.explainDate : '')
      setCoverBuyerName(typeof c.buyerName === 'string' ? c.buyerName : '')
      if (typeof c.dealType === 'string') setCoverDealType(c.dealType)
      if (typeof c.buildingKind === 'string') setCoverBuildingKind(c.buildingKind)
      setCoverSellerAddress(typeof c.sellerAddress === 'string' ? c.sellerAddress : null)
      setCoverSellerName(typeof c.sellerName === 'string' ? c.sellerName : null)
    }
    const a = saved.attachmentEdits
    if (a === null || (isObj(a) && isObj(a.preset) && Array.isArray(a.extra))) setAttachmentEdits(a)
    // 書類の一覧は、保存してあれば元の形（PDF をページごとにまとめた形）で戻す
    const docs = fromSavedDocList(saved.pdfs)
    if (docs) setPdfs(docs)
    const refs = fromSavedDocList(saved.refPdfs)
    if (refs) setRefPdfs(refs)
  }

  // 開き直し：juusetsu_edits の行を読み、保存してあったものを戻す。読み終わる（行がない場合も含む）までは保存しない
  const loadSavedEdits = (id) => {
    editsLoadRef.current = id
    editsLoadFailedRef.current = ''
    Promise.resolve()
      .then(() => supabase.from(EDITS_TABLE).select('edits').eq('run_id', id).limit(1))
      .then(res => {
        if (res && res.error) throw res.error
        if (!serverMountedRef.current || editsLoadRef.current !== id) return
        editsLoadRef.current = ''
        // 読み込みの間に新しい生成に替わっていたら、戻さない
        if (editsCurrentRunRef.current !== id) return
        const row = res && Array.isArray(res.data) && res.data.length > 0 ? res.data[0] : null
        if (row) applySavedEdits(row.edits)
        editsSkipRef.current = id
        editsSaveRunRef.current = id
        setEditsSaveRun(id)
      })
      .catch(() => {
        if (!serverMountedRef.current || editsLoadRef.current !== id) return
        // 読めなかったときは保存しない（読み込みは次の変更のときにやり直す）
        editsLoadFailedRef.current = id
        setEditsSaveError(true)
      })
  }

  // 新しい流れ：保存してある生成を開き直す（URL の run・最近の生成の一覧から）。
  // 受付（/api/pro-docs-start）は呼ばず、進み具合を聞くところから続ける
  const openSavedRun = (savedRunId) => {
    // analyzing の画面を出しても自動で生成を始めないように、先に apiCalledRef を立てる
    apiCalledRef.current = true
    setRunId(savedRunId)
    setLogIndex(logs.length - 1)
    setScreen('analyzing')
    // 最初の返事で住所などを戻したあと、juusetsu_edits を読んで手入力などを戻す
    const onFirstStatus = (data) => {
      const referenceSent = restoreFromStatus(data)
      loadSavedEdits(savedRunId)
      return referenceSent
    }
    followServerRun(savedRunId, () => { setScreen('draft') }, { onFirstStatus: onFirstStatus })
      .catch(err => {
        if (err && err.notFound) {
          // 見つからない（他人の runId・消えた生成）ときは、URL から run を外して入力画面にする
          replaceRunInUrl('')
          setRunId('')
          setApiError('前回の下書きが見つかりませんでした')
          setApiNeedLogin(false)
        } else {
          setApiError((err && err.message) || 'ドラフト生成に失敗しました')
          setApiNeedLogin(err && err.needLogin === true)
        }
        apiCalledRef.current = false
        setScreen('input')
      })
  }

  // 新しい流れ：URL に run があれば、画面を開いたときに1回だけその生成を開き直す（?beta=0 のときは run を無視する）
  useEffect(() => {
    if (!isBeta) return
    const savedRunId = new URLSearchParams(window.location.search).get('run') || ''
    if (!savedRunId) return
    openSavedRun(savedRunId)
    // 画面を開いたときに1回だけ動かす（isBeta と URL は途中で変わらない）
  }, [])

  // 新しい流れ：最近の生成の一覧の行を押したとき。URL に run を入れて、URL から開くときと同じ処理で開き直す（受付は呼ばない）
  const openRecentRun = (id) => {
    if (!isBeta || !id) return
    // 今この画面で開いている生成で下書きがあるなら、そのまま下書き画面に戻る
    // （読み直すと、まだ保存し終わっていない新しい手入力を、前に保存した内容で置き換えてしまうため）
    if (id === runId && draft) {
      replaceRunInUrl(id)
      setScreen('draft')
      return
    }
    // 待っている保存はすぐ済ませ、開き直す生成の juusetsu_edits を読み終わるまでは、どの run にも保存しない
    flushEditsSave()
    editsSaveRunRef.current = ''
    setEditsSaveRun('')
    replaceRunInUrl(id)
    // 前に開いていた生成の手入力などを持ち越さない（新しい生成のボタンと同じく、取引態様・建物の種類は残す）
    setManualEdits({})
    setTouchedFields({})
    setAttachmentEdits(null)
    setCoverExplainDate('')
    setCoverBuyerName('')
    setCoverSellerAddress(null)
    setCoverSellerName(null)
    setDraft(null)
    setChatMessages([])
    setExportResult(null)
    setApiError('')
    setApiNeedLogin(false)
    setRegenError('')
    setRegenNeedLogin(false)
    openSavedRun(id)
  }

  // 新しい流れ：入力画面を出すたびに、最近の生成の一覧を読む（ログインしているときだけ）。読めなくても入力画面の操作は止めない
  const currentUserId = user ? user.id : ''
  useEffect(() => {
    if (!isBeta) return
    if (screen !== 'input' || !currentUserId) return
    let alive = true
    getServerToken()
      .then(token => fetch('/api/pro-docs-list', {
        method: 'GET',
        headers: { Authorization: 'Bearer ' + token },
        cache: 'no-store',
      }))
      .then(r => r.json().catch(() => ({})).then(data => {
        if (!r.ok || !data || !Array.isArray(data.runs)) throw new Error('list_failed')
        return data.runs
      }))
      .then(runs => {
        if (!alive) return
        setRecentRuns(runs)
        setRecentError(false)
      })
      .catch(() => {
        if (alive) setRecentError(true)
      })
    return () => { alive = false }
  }, [screen, currentUserId])

  // 新しい流れ：ブラウザの「戻る」（popstate）で下書き画面から離れるときは、「入力画面に戻る」ボタンと同じ処理で入力画面に戻す。
  // 入力画面での「戻る」はブラウザの動きに任せる（何もしない）
  useEffect(() => {
    if (!isBeta) return
    // 読み込み直したページでは、前のページで足した履歴の印を外す（前のページの履歴と混ざらないように）
    if (isDraftHistoryEntry(window.history.state)) clearDraftHistoryMark()
    const onPopState = () => {
      if (historyBackPendingRef.current) {
        // ボタンなどで入力画面に戻ったあと、こちらから呼んだ history.back() の分
        historyBackPendingRef.current = false
        if (historyRunIdRef.current) replaceRunInUrl(historyRunIdRef.current)
        if (historyScreenRef.current === 'draft' && !isDraftHistoryEntry(window.history.state)) pushDraftHistoryEntry()
        return
      }
      if (historyScreenRef.current !== 'draft' || isDraftHistoryEntry(window.history.state)) return
      // URL は「入力画面に戻る」ボタンを押したときと同じく、今の run を入れたままにする
      if (historyRunIdRef.current) replaceRunInUrl(historyRunIdRef.current)
      setScreen('input')
    }
    window.addEventListener('popstate', onPopState)
    return () => { window.removeEventListener('popstate', onPopState) }
  }, [])

  // 新しい流れ：下書き画面に移るときに履歴を1つ足す（すでに足した履歴の上にいるときは足さない＝何度開き直しても「戻る」1回で入力画面）。
  // ブラウザの「戻る」以外（「入力画面に戻る」ボタンなど）で入力画面に戻ったときは、足した履歴を戻しておく
  useEffect(() => {
    if (!isBeta) return
    const prevScreen = historyScreenRef.current
    historyScreenRef.current = screen
    if (screen === 'draft') {
      // こちらから history.back() を呼んで待っている間は、popstate のほうで足す
      if (historyBackPendingRef.current) return
      if (!isDraftHistoryEntry(window.history.state)) pushDraftHistoryEntry()
      return
    }
    if (screen === 'input' && prevScreen === 'draft' && !historyBackPendingRef.current && isDraftHistoryEntry(window.history.state)) {
      historyBackPendingRef.current = true
      window.history.back()
    }
  }, [screen])

  useEffect(() => {
    historyRunIdRef.current = runId
  }, [runId])

  // 新しい流れ：手入力などが変わったら、変更が止まってから2秒後に保存する（保存してよい run のときだけ）
  useEffect(() => {
    if (!isBeta) return
    editsCurrentRunRef.current = runId
    // 開き直しの読み込みに失敗していた run は、保存せずに読み込みをやり直す
    if (runId && editsLoadFailedRef.current === runId) {
      loadSavedEdits(runId)
      return
    }
    if (!runId || runId !== editsSaveRun || editsSaveRunRef.current !== runId) return
    const snap = buildEditsPayload()
    if (editsSkipRef.current === runId) {
      // 読み込んだ直後：読み込んだ内容は保存済みとして扱い、書き戻さない
      editsSkipRef.current = ''
      editsSavedJsonRef.current[runId] = JSON.stringify(snap)
      return
    }
    editsQueueRef.current[runId] = snap
    scheduleEditsSave()
  }, [runId, editsSaveRun, manualEdits, touchedFields, coverExplainDate, coverBuyerName, coverDealType, coverBuildingKind, coverSellerAddress, coverSellerName, attachmentEdits, pdfs, refPdfs])

  // 新しい流れ：画面が隠れたとき・pagehide・画面を離れたときは、待たずにすぐ保存する
  useEffect(() => {
    if (!isBeta) return
    const onEditsHidden = () => { if (document.hidden) flushEditsSave() }
    document.addEventListener('visibilitychange', onEditsHidden)
    window.addEventListener('pagehide', flushEditsSave)
    return () => {
      document.removeEventListener('visibilitychange', onEditsHidden)
      window.removeEventListener('pagehide', flushEditsSave)
      flushEditsSave()
    }
  }, [])

  useEffect(() => {
    if (screen !== 'analyzing') return
    if (logIndex < logs.length - 1) {
      const timer = setTimeout(() => setLogIndex(prev => prev + 1), 1000)
      return () => clearTimeout(timer)
    }
    if (apiCalledRef.current) return
    apiCalledRef.current = true
    const timer = setTimeout(() => {
      runGenerate(() => { setScreen('draft') }, { fresh: true })
      .catch(err => {
        setApiError((err && err.message) || 'ドラフト生成に失敗しました')
        setApiNeedLogin(err && err.needLogin === true)
        apiCalledRef.current = false
        setScreen('input')
      })
    }, 1000)
    return () => clearTimeout(timer)
  }, [screen, logIndex])

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [chatMessages])

  // target が 'reference' のときは参考重説に、それ以外は書類に追加する。
  // 重複・件数・合計サイズは、書類と参考重説を合わせて調べる
  const handleFileChange = (e, target) => {
    const files = Array.from(e.target.files)
    e.target.value = ''
    if (files.length === 0) return

    const isReference = target === 'reference'
    const setList = isReference ? setRefPdfs : setPdfs
    const setError = isReference ? setRefFileError : setFileError
    // もう一方の一覧（参考重説なら書類、書類なら参考重説）
    const others = isReference ? pdfs : refPdfs

    setError('')
    setFileProcessing(true)

    // 1件ずつ変換し、上限に達したらそこで打ち切る
    let accepted = (isReference ? refPdfs : pdfs).slice()
    let errorMessage = ''
    // 中身が同じで追加しなかった書類の名前
    const duplicateNames = []
    // アップロードに失敗して追加しなかった書類の名前
    const uploadFailedNames = []
    // HEIC から JPEG に変換できず追加しなかった写真の名前
    const heicFailedNames = []
    // アップロード先のユーザーID（ログイン中のセッションから取る）
    let userId = ''
    let chain = supabase.auth.getSession()
      .then(({ data }) => {
        const session = data ? data.session : null
        userId = session && session.user ? session.user.id : ''
      })
      .catch(() => { userId = '' })

    files.forEach(file => {
      chain = chain.then(() => {
        // 追加済みの一覧（今回まとめて選んだ中で先に追加したものを含む）と中身で比べる。
        // 元のファイルの大きさ（sourceSize）が同じものがあるときだけ、両方の SHA-256 を計算して比べる。
        // 画像に変換したPDFも、変換前の元のファイルで比べる。ハッシュを計算できなければ重複ではないものとして扱う
        const sameSize = accepted.concat(others).filter(f => f.sourceSize === file.size)
        let newHash = null
        let check = Promise.resolve(false)
        if (sameSize.length > 0) {
          check = hashFileContent(file).then(hash => {
            newHash = hash
            if (!hash) return false
            let found = false
            let compare = Promise.resolve()
            sameSize.forEach(entry => {
              compare = compare.then(() => {
                if (found) return null
                return getEntryHash(entry).then(h => {
                  if (h && h === hash) found = true
                  return null
                })
              })
            })
            return compare.then(() => found)
          })
        }
        return check.then(isDuplicate => {
        if (isDuplicate) {
          duplicateNames.push(file.name)
          return null
        }
        if (accepted.length + others.length >= MAX_FILE_COUNT) {
          errorMessage = others.length > 0 || isReference ? '書類と参考重説は合わせて最大50件までです' : '書類は最大50件までです'
          return null
        }
        return (isReference ? processReferenceFile : processFile)(file, () => setFileConverting(true))
          .then(result => {
            setFileConverting(false)
            // sourceFile はハッシュを後から計算するためだけに持つ（API には送らない）
            const processed = Object.assign({}, result, { sourceSize: file.size, sourceFile: file })
            if (newHash) processed.sourceHash = newHash
            let totalSize = processed.bytes
            for (const f of accepted.concat(others)) {
              totalSize = totalSize + f.bytes
            }
            if (totalSize > MAX_TOTAL_FILE_BYTES) {
              errorMessage = others.length > 0 || isReference ? '書類と参考重説の合計サイズが上限（20MB）を超えています' : '書類の合計サイズが上限（20MB）を超えています'
              return null
            }
            return uploadProcessed(processed, userId)
              .then(uploaded => {
                accepted = accepted.concat([uploaded])
                return null
              })
              .catch(() => {
                uploadFailedNames.push(file.name)
                return null
              })
          })
          .catch(err => {
            setFileConverting(false)
            if (err && err.code === 'heic_convert') {
              heicFailedNames.push(file.name)
              return null
            }
            errorMessage = (err && err.message) || '書類の読み込みに失敗しました'
            return null
          })
        })
      })
    })

    chain.then(() => {
      const messages = []
      if (errorMessage) messages.push(errorMessage)
      if (duplicateNames.length > 0) {
        messages.push('同じ書類がすでに追加されているため、追加しませんでした：' + duplicateNames.join('、'))
      }
      if (uploadFailedNames.length > 0) {
        messages.push('書類のアップロードに失敗しました：' + uploadFailedNames.join('、'))
      }
      if (heicFailedNames.length > 0) {
        messages.push('写真を変換できませんでした：' + heicFailedNames.join('、') + '（JPEG で保存し直して追加してください）')
      }
      setList(accepted)
      setError(messages.join(' ／ '))
      setFileConverting(false)
      setFileProcessing(false)
    })
  }

  // 変換済みの書類を Storage にアップロードし、path を持たせた形で返す（ページ画像はページごと）。
  // アップロードが済んだら base64 の data は持ち続けない（送るのは path だけのため）。
  // 途中で失敗したら、その書類でアップロード済みのページを消してから失敗を返す
  const uploadProcessed = (processed, userId) => {
    const uploadOne = (base64, mediaType) => {
      const path = buildStoragePath(userId, uploadId, mediaType)
      if (!path) return Promise.reject(new Error('upload_path'))
      return supabase.storage.from(DOCS_BUCKET)
        .upload(path, base64ToBlob(base64, mediaType), { contentType: mediaType, upsert: false })
        .then(({ error }) => {
          if (error) throw error
          return path
        })
    }
    if (Array.isArray(processed.pages)) {
      const pages = []
      let chain = Promise.resolve()
      processed.pages.forEach(p => {
        chain = chain.then(() => uploadOne(p.data, p.mediaType).then(path => {
          // 参考重説のページだけ label を持つ（書類のページは今までと同じ形）
          pages.push(p.label ? { path: path, mediaType: p.mediaType, label: p.label } : { path: path, mediaType: p.mediaType })
        }))
      })
      return chain
        .then(() => Object.assign({}, processed, { data: '', pages: pages }))
        .catch(err => {
          removeStoragePaths(pages.map(p => p.path))
          throw err
        })
    }
    return uploadOne(processed.data, processed.mediaType)
      .then(path => Object.assign({}, processed, { data: '', path: path }))
  }

  // Storage のファイルを消す。失敗しても画面の処理は止めない
  const removeStoragePaths = (paths) => {
    const list = paths.filter(p => typeof p === 'string' && p !== '')
    if (list.length === 0) return
    Promise.resolve()
      .then(() => supabase.storage.from(DOCS_BUCKET).remove(list))
      .catch(() => null)
  }

  const removeFile = (index) => {
    if (isBeta && serverGenerating) { setFileError('生成中は書類を外せません。完了してからお試しください'); return }
    setFileError('')
    const target = pdfs[index]
    if (target) {
      removeStoragePaths(Array.isArray(target.pages) ? target.pages.map(p => p.path) : [target.path])
    }
    setPdfs(prev => prev.filter((_, i) => i !== index))
  }

  const removeReferenceFile = (index) => {
    if (isBeta && serverGenerating) { setFileError('生成中は書類を外せません。完了してからお試しください'); return }
    setRefFileError('')
    const target = refPdfs[index]
    if (target) {
      removeStoragePaths(Array.isArray(target.pages) ? target.pages.map(p => p.path) : [target.path])
    }
    setRefPdfs(prev => prev.filter((_, i) => i !== index))
  }

  const handleRegenerate = () => {
    if (regenLoading) return
    setRegenLoading(true)
    setRegenError('')
    setRegenNeedLogin(false)
    runGenerate()
      .then(() => { setRegenLoading(false) })
      .catch(err => {
        setRegenError((err && err.message) || 'ドラフト生成に失敗しました')
        setRegenNeedLogin(err && err.needLogin === true)
        setRegenLoading(false)
      })
  }

  const handleTemplateChange = (e) => {
    const files = Array.from(e.target.files)
    e.target.value = ''
    if (files.length === 0) return
    setExportError('')
    setExportNeedLogin(false)
    setExportResult(null)
    setTemplateFile(files[0])
  }

  const handleExport = () => {
    if (!templateFile || exportLoading) return
    setExportLoading(true)
    setExportError('')
    setExportNeedLogin(false)
    setExportResult(null)

    readAsDataUrl(templateFile)
      .then(dataUrl => {
        const template = base64Part(dataUrl)
        return supabase.auth.getSession().then(({ data }) => {
          const session = data ? data.session : null
          const token = session ? session.access_token : ''
          if (!token) {
            const e = new Error('ログインの有効期限が切れました。再度ログインしてください')
            e.needLogin = true
            throw e
          }
          return fetch('/api/juusetsu-export', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer ' + token,
            },
            body: JSON.stringify({ template: template, draft: buildMergedDraft(), propertyType: propertyType }),
          })
        })
      })
      .then(r => r.json().catch(() => ({})).then(data => {
        if (!r.ok) throw describeApiError(data)
        return data
      }))
      .then(data => {
        const binary = atob(data.file || '')
        const bytes = new Uint8Array(binary.length)
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i)
        }
        const blob = new Blob([bytes], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = data.filename || '重要事項説明書_下書き.xlsx'
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
        const skippedList = Array.isArray(data.skipped) ? data.skipped : []
        // 用途地域から斜線制限を自動で書けなかった理由（件数には含めず、注意書きで知らせる）
        const slopeReasons = skippedList.filter(s => s && s.field === 'height_slope').map(s => s.reason)
        setExportResult({
          written: data.written || 0,
          // 表紙（cover）・その他の事項（others）・添付書類（attachments）・斜線制限（height_slope）の未入力は「書類から判定できなかった」件数に含めない
          skipped: skippedList.filter(s => !s || (s.category !== 'cover' && s.category !== 'others' && s.category !== 'attachments' && s.field !== 'height_slope')).length,
          slopeNotApplicable: slopeReasons.indexOf('not_applicable') !== -1,
          slopeNorthNeedsCheck: slopeReasons.indexOf('north_needs_check') !== -1,
        })
        setExportLoading(false)
      })
      .catch(err => {
        setExportError((err && err.message) || '転記に失敗しました')
        setExportNeedLogin(err && err.needLogin === true)
        setExportLoading(false)
      })
  }

  const handleChatSubmit = () => {
    if (!chatInput.trim() || chatLoading) return
    const userMsg = chatInput.trim()
    setChatMessages(prev => [...prev, { role: 'user', content: userMsg }])
    setChatInput('')
    setChatLoading(true)
    fetch('/api/claude', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 1000,
        source_tool: 'main',
        feature: 'pro_docs_chat',
        system: 'あなたは重要事項説明書の専門家です。宅建士・不動産業者の質問に簡潔に答えてください。',
        messages: [
          ...chatMessages.map(m => ({ role: m.role, content: m.content })),
          { role: 'user', content: userMsg }
        ]
      })
    })
    .then(r => r.json())
    .then(data => {
      setChatMessages(prev => [...prev, { role: 'assistant', content: data.text || '回答を取得できませんでした' }])
      setChatLoading(false)
    })
    .catch(() => {
      setChatMessages(prev => [...prev, { role: 'assistant', content: 'エラーが発生しました。' }])
      setChatLoading(false)
    })
  }

  // 手入力を最優先し、無ければ draft の値を返す。
  // draft の値は文字列か { value, note } のどちらか。
  const getFieldValue = (categoryKey, fieldKey) => {
    const edits = manualEdits[categoryKey]
    if (edits && typeof edits[fieldKey] === 'string' && edits[fieldKey] !== '') {
      return edits[fieldKey]
    }
    const section = draft ? draft[categoryKey] : null
    const raw = section && typeof section === 'object' ? section[fieldKey] : null
    if (raw === null || raw === undefined) return null
    if (typeof raw === 'object') {
      const v = raw.value
      return v === null || v === undefined || v === '' ? null : v
    }
    return raw === '' ? null : raw
  }

  const isManualField = (categoryKey, fieldKey) => {
    const edits = manualEdits[categoryKey]
    return edits && typeof edits[fieldKey] === 'string' && edits[fieldKey] !== '' ? true : false
  }

  const hasManualInCategory = (categoryKey) => {
    const edits = manualEdits[categoryKey]
    if (!edits) return false
    for (const k of Object.keys(edits)) {
      if (typeof edits[k] === 'string' && edits[k] !== '') return true
    }
    return false
  }

  // 空文字はキーごと削除し、AIの値に戻す
  const updateManualEdit = (categoryKey, fieldKey, text) => {
    setTouchedFields(prev => {
      const next = Object.assign({}, prev)
      next[categoryKey] = Object.assign({}, next[categoryKey] || {}, { [fieldKey]: true })
      return next
    })
    setManualEdits(prev => {
      const next = Object.assign({}, prev)
      const section = Object.assign({}, next[categoryKey] || {})
      if (text === '') {
        delete section[fieldKey]
      } else {
        section[fieldKey] = text
      }
      if (Object.keys(section).length === 0) {
        delete next[categoryKey]
      } else {
        next[categoryKey] = section
      }
      return next
    })
  }

  // 転記用。draft のディープコピーに手入力を重ねる（draft state は書き換えない）
  const buildMergedDraft = () => {
    const base = draft ? JSON.parse(JSON.stringify(draft)) : {}
    for (const categoryKey of Object.keys(manualEdits)) {
      const edits = manualEdits[categoryKey] || {}
      const section =
        base[categoryKey] && typeof base[categoryKey] === 'object' ? base[categoryKey] : {}
      for (const fieldKey of Object.keys(edits)) {
        const text = edits[fieldKey]
        if (typeof text !== 'string' || text === '') continue
        const original = section[fieldKey]
        if (original !== null && original !== undefined && typeof original === 'object') {
          section[fieldKey] = Object.assign({}, original, { value: text })
        } else {
          section[fieldKey] = { value: text, note: null }
        }
      }
      base[categoryKey] = section
    }

    // 表紙（cover）。空の項目は入れない
    const cover = {}
    const putCover = (key, text) => {
      const t = typeof text === 'string' ? text.trim() : ''
      if (t !== '') cover[key] = t
    }
    putCover('explain_date', coverExplainDate)
    putCover('buyer_name', coverBuyerName)
    putCover('deal_type', coverDealType)
    if (propertyType === '戸建') putCover('building_kind', coverBuildingKind)
    const sellerName = currentSellerName()
    putCover('seller_address', currentSellerAddress())
    putCover('seller_name', sellerName)
    putCover('seller_name_cover', sellerName)
    for (const f of COMPANY_FIELDS) {
      putCover(f.key, companyProfile[f.key] || '')
    }
    putCover('guarantee_branch', companyProfile.guarantee_branch || '')
    // 選んだ宅建士の項目を入れる
    const selectedAgent = getSelectedAgent()
    for (const f of AGENT_FIELDS) {
      putCover(f.key, selectedAgent[f.key] || '')
    }
    // 売主の氏名が登記の所有者と同じときだけ「同じ」にチェックする
    const normName = (text) => String(text || '').replace(/[\s　]/g, '')
    const ownerName = normName(getAiRightsValue('owner_name'))
    if (normName(sellerName) !== '' && ownerName !== '' && normName(sellerName) === ownerName) {
      cover.same_as_owner = '同じ'
    }
    base.cover = cover

    // 添付書類。☑ の付いた書類名を画面の並び順に「、」でつなぐ。1つもなければ入れない
    const attachmentList = buildAttachmentList()
    if (attachmentList !== '') {
      base.attachments = { list: attachmentList }
    }

    // Ⅲ その他の事項（文例集で選んだ文章）。選んだ文例がなければ入れない
    const othersText = buildPhraseText()
    if (othersText !== '') {
      base.others = { text: othersText }
    }

    return base
  }

  // AI の答え（property_info.attached_documents）を書類名の配列にする
  const getAiAttachmentNames = () => {
    const section = draft ? draft.property_info : null
    const raw = section && typeof section === 'object' ? section.attached_documents : null
    let value = raw
    if (raw !== null && raw !== undefined && typeof raw === 'object') value = raw.value
    if (value === null || value === undefined) return []
    const names = []
    String(value).split(/[、，,]/).forEach(n => {
      const t = n.trim()
      if (t !== '' && names.indexOf(t) === -1) names.push(t)
    })
    return names
  }

  // 画面に出す添付書類の状態。宅建士が操作していなければ AI の答えから作る
  const getAttachmentState = () => {
    if (attachmentEdits) return attachmentEdits
    const presets = ATTACHMENT_PRESETS[propertyType] || []
    const names = getAiAttachmentNames()
    const preset = {}
    const presetNames = []
    for (const p of presets) {
      preset[p.label] = p.label !== ATTACHMENT_PRESET_OFF && p.names.some(n => names.indexOf(n) !== -1)
      p.names.forEach(n => presetNames.push(n))
    }
    const extra = names
      .filter(n => presetNames.indexOf(n) === -1)
      .map((n, i) => ({ id: 'ai_' + i, name: n, on: true }))
    return { preset: preset, extra: extra }
  }

  // 操作のたびに今の状態を写し取ってから変える（以後は AI の答えで上書きしない）
  const updateAttachments = (change) => {
    setAttachmentEdits(prev => {
      const current = prev || getAttachmentState()
      const next = {
        preset: Object.assign({}, current.preset),
        extra: current.extra.map(e => Object.assign({}, e)),
      }
      change(next)
      return next
    })
  }

  const toggleAttachmentPreset = (label) => {
    updateAttachments(next => { next.preset[label] = next.preset[label] !== true })
  }

  const updateAttachmentExtra = (id, patch) => {
    updateAttachments(next => {
      next.extra = next.extra.map(e => (e.id === id ? Object.assign({}, e, patch) : e))
    })
  }

  const removeAttachmentExtra = (id) => {
    updateAttachments(next => { next.extra = next.extra.filter(e => e.id !== id) })
  }

  const addAttachmentExtra = () => {
    const id = 'add_' + Date.now()
    updateAttachments(next => { next.extra = next.extra.concat([{ id: id, name: '', on: true }]) })
  }

  // 転記用の文字列：☑ の印刷済みの書類名、☑ の空でないその他の書類名の順に「、」でつなぐ
  const buildAttachmentList = () => {
    const state = getAttachmentState()
    const names = []
    for (const p of (ATTACHMENT_PRESETS[propertyType] || [])) {
      if (state.preset[p.label] === true) names.push(p.label)
    }
    for (const e of state.extra) {
      const t = typeof e.name === 'string' ? e.name.trim() : ''
      if (e.on === true && t !== '') names.push(t)
    }
    return names.join('、')
  }

  // 今の物件種別が対象で、選ばれている文例
  const getActivePhrases = (group) => {
    return phrases.filter(p => p.group === group && p.on === true && p.types.indexOf(propertyType) !== -1 && p.text.trim() !== '')
  }

  // 転記用の文章：その他の事項を番号付きで並べ、特約条項があれば見出しを付けて続け、最後に「以下余白」
  const buildPhraseText = () => {
    const othersList = getActivePhrases('others')
    const specialList = getActivePhrases('special')
    if (othersList.length === 0 && specialList.length === 0) return ''
    const blocks = []
    if (othersList.length > 0) {
      blocks.push(othersList.map((p, i) => (i + 1) + '. ' + p.text.trim()).join('\n'))
    }
    if (specialList.length > 0) {
      blocks.push('【売買契約特約条項】\n' + specialList.map((p, i) => (i + 1) + '. ' + p.text.trim()).join('\n'))
    }
    return blocks.join('\n\n') + '\n以下余白'
  }

  const updatePhrase = (id, patch) => {
    setPhrasesMessage('')
    setPhrases(prev => prev.map(p => (p.id === id ? Object.assign({}, p, patch) : p)))
  }

  const togglePhraseType = (id, type) => {
    setPhrasesMessage('')
    setPhrases(prev => prev.map(p => {
      if (p.id !== id) return p
      const types = p.types.indexOf(type) !== -1 ? p.types.filter(t => t !== type) : p.types.concat([type])
      return Object.assign({}, p, { types: types })
    }))
  }

  const removePhrase = (id) => {
    setPhrasesMessage('')
    setPhrases(prev => prev.filter(p => p.id !== id))
    if (editingPhraseId === id) setEditingPhraseId(null)
  }

  // 新しい文例は、今の物件種別だけを対象にし、選んだ状態・編集中で追加する
  const addPhrase = (group) => {
    const id = group + '_' + Date.now()
    setPhrasesMessage('')
    setPhrases(prev => prev.concat([{ id: id, group: group, title: '', text: '', types: propertyType ? [propertyType] : [], on: true }]))
    setEditingPhraseId(id)
  }

  const savePhrases = () => {
    try {
      localStorage.setItem(PHRASES_KEY, JSON.stringify({ phrases: phrases }))
      setPhrasesMessage('保存しました')
    } catch (e) {
      setPhrasesMessage('保存できませんでした（ブラウザの設定を確認してください）')
    }
  }

  // 1回目は確認の文言を出し、2回目で初期文例に戻す
  const resetPhrases = () => {
    if (!phrasesResetConfirm) {
      setPhrasesResetConfirm(true)
      setPhrasesMessage('')
      return
    }
    setPhrases(DEFAULT_PHRASES.map(p => Object.assign({}, p, { types: p.types.slice() })))
    setEditingPhraseId(null)
    setPhrasesResetConfirm(false)
    setPhrasesMessage('初期文例に戻しました（「保存」を押すと次回もこの内容になります）')
  }

  const renderPhraseGroup = (group, heading) => {
    const list = phrases.filter(p => p.group === group && p.types.indexOf(propertyType) !== -1)
    return (
      <div style={{ marginBottom: '16px' }}>
        <div style={{ fontSize: '13px', fontWeight: '500', color: '#E2E8F0', marginBottom: '8px' }}>{heading}</div>
        {list.length === 0 ? (
          <div style={{ fontSize: '12px', color: '#64748B', marginBottom: '8px' }}>この物件種別の文例はありません</div>
        ) : null}
        {list.map(p => (
          <div key={p.id} style={{ border: '1px solid #1E293B', borderRadius: '8px', padding: '10px 12px', marginBottom: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
              <input
                type="checkbox"
                checked={p.on === true}
                onChange={() => updatePhrase(p.id, { on: !p.on })}
                style={{ fontSize: '16px', width: '18px', height: '18px', marginTop: '2px', accentColor: '#c9a84c', cursor: 'pointer', flexShrink: 0 }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '13px', color: '#E2E8F0' }}>{p.title || '（タイトルなし）'}</div>
                <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px', wordBreak: 'break-all' }}>
                  {p.text.length > 40 ? p.text.slice(0, 40) + '…' : p.text}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                <button
                  onClick={() => setEditingPhraseId(editingPhraseId === p.id ? null : p.id)}
                  style={{ background: 'transparent', border: '1px solid #334155', color: '#94A3B8', padding: '4px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: '400' }}
                >
                  {editingPhraseId === p.id ? '閉じる' : '編集'}
                </button>
                <button
                  onClick={() => removePhrase(p.id)}
                  style={{ background: 'transparent', border: '1px solid #7F1D1D', color: '#EF4444', padding: '4px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: '400' }}
                >
                  削除
                </button>
              </div>
            </div>
            {editingPhraseId === p.id ? (
              <div style={{ marginTop: '12px' }}>
                {renderCoverText('タイトル', p.title, (text) => updatePhrase(p.id, { title: text }))}
                <div style={{ marginBottom: '12px' }}>
                  <div style={coverLabelStyle}>本文</div>
                  <textarea
                    rows={4}
                    value={p.text}
                    onChange={e => updatePhrase(p.id, { text: e.target.value })}
                    style={Object.assign({}, coverInputStyle, { resize: 'vertical', fontFamily: 'inherit', lineHeight: '1.6' })}
                  />
                </div>
                <div style={coverLabelStyle}>対象の物件種別</div>
                <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                  {PHRASE_TYPES.map(t => (
                    <label key={t} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: '#E2E8F0', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={p.types.indexOf(t) !== -1}
                        onChange={() => togglePhraseType(p.id, t)}
                        style={{ fontSize: '16px', width: '16px', height: '16px', accentColor: '#c9a84c', cursor: 'pointer' }}
                      />
                      {t}
                    </label>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ))}
        <button
          onClick={() => addPhrase(group)}
          style={{ background: 'transparent', border: '1px dashed #475569', color: '#64748B', padding: '10px', width: '100%', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: '400' }}
        >
          文例を追加
        </button>
      </div>
    )
  }

  // rights の値を文字列で返す。手入力（manualEdits.rights）があればそれを優先し、
  // 無ければ AIドラフトの値（{ value, note } の場合は value）を返す
  const getAiRightsValue = (fieldKey) => {
    const edits = manualEdits.rights
    if (edits && typeof edits[fieldKey] === 'string' && edits[fieldKey] !== '') {
      return edits[fieldKey]
    }
    const section = draft ? draft.rights : null
    const raw = section && typeof section === 'object' ? section[fieldKey] : null
    if (raw === null || raw === undefined) return ''
    if (typeof raw === 'object') {
      const v = raw.value
      return v === null || v === undefined ? '' : String(v)
    }
    return String(raw)
  }

  // 売主の住所・氏名は、手で入力していない間は AI ドラフトの値を使う
  const currentSellerAddress = () => {
    return coverSellerAddress !== null ? coverSellerAddress : getAiRightsValue('owner_address')
  }
  const currentSellerName = () => {
    return coverSellerName !== null ? coverSellerName : getAiRightsValue('owner_name')
  }

  const updateCompanyField = (key, text) => {
    setCompanySaveMessage('')
    setCompanyProfile(prev => Object.assign({}, prev, { [key]: text }))
  }

  const getAgents = () => {
    return Array.isArray(companyProfile.agents) ? companyProfile.agents : []
  }

  // 選んだ宅建士（範囲外なら1人目、未登録なら空）
  const getSelectedAgent = () => {
    const agents = getAgents()
    if (agents.length === 0) return {}
    const index = selectedAgentIndex < agents.length ? selectedAgentIndex : 0
    return agents[index] || {}
  }

  const updateAgentField = (index, key, text) => {
    setCompanySaveMessage('')
    setCompanyProfile(prev => {
      const agents = Array.isArray(prev.agents) ? prev.agents.slice() : []
      agents[index] = Object.assign({}, agents[index] || {}, { [key]: text })
      return Object.assign({}, prev, { agents: agents })
    })
  }

  const addAgent = () => {
    setCompanySaveMessage('')
    setCompanyProfile(prev => {
      const agents = Array.isArray(prev.agents) ? prev.agents.slice() : []
      agents.push({})
      return Object.assign({}, prev, { agents: agents })
    })
  }

  const removeAgent = (index) => {
    setCompanySaveMessage('')
    setCompanyProfile(prev => {
      const agents = Array.isArray(prev.agents) ? prev.agents.slice() : []
      agents.splice(index, 1)
      return Object.assign({}, prev, { agents: agents })
    })
    // 選択中の宅建士の番号を、削除後の並びに合わせる
    if (index < selectedAgentIndex) {
      setSelectedAgentIndex(selectedAgentIndex - 1)
    } else if (index === selectedAgentIndex) {
      setSelectedAgentIndex(0)
    }
  }

  // 説明をする宅建士を選んだら、その番号だけを保存済みの自社情報に書き足す
  const selectAgent = (index) => {
    setSelectedAgentIndex(index)
    try {
      const raw = localStorage.getItem(COMPANY_PROFILE_KEY)
      const saved = raw ? JSON.parse(raw) : {}
      const next = saved && typeof saved === 'object' ? saved : {}
      next.selected_agent = index
      localStorage.setItem(COMPANY_PROFILE_KEY, JSON.stringify(next))
    } catch (e) { }
  }

  const saveCompanyProfile = () => {
    try {
      const toSave = Object.assign({}, companyProfile, { selected_agent: selectedAgentIndex })
      localStorage.setItem(COMPANY_PROFILE_KEY, JSON.stringify(toSave))
      setCompanySaveMessage('保存しました')
    } catch (e) {
      setCompanySaveMessage('保存できませんでした（ブラウザの設定を確認してください）')
    }
  }

  const coverInputStyle = { fontSize: '16px', background: '#111827', border: '1px solid #1E293B', color: '#E2E8F0', padding: '12px 16px', borderRadius: '8px', width: '100%', boxSizing: 'border-box', outline: 'none' }
  const coverLabelStyle = { fontSize: '12px', color: '#94A3B8', marginBottom: '6px' }

  const renderCoverText = (label, value, onChange, placeholder) => {
    return (
      <div style={{ marginBottom: '12px' }}>
        <div style={coverLabelStyle}>{label}</div>
        <input
          type="text"
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder || ''}
          style={coverInputStyle}
        />
      </div>
    )
  }

  const renderCoverSelect = (label, value, onChange, options) => {
    return (
      <div style={{ marginBottom: '12px' }}>
        <div style={coverLabelStyle}>{label}</div>
        <select
          value={value}
          onChange={e => onChange(e.target.value)}
          style={coverInputStyle}
        >
          {options.map(o => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>
      </div>
    )
  }

  let manualEditCount = 0
  for (const categoryKey of Object.keys(manualEdits)) {
    const edits = manualEdits[categoryKey] || {}
    for (const fieldKey of Object.keys(edits)) {
      if (typeof edits[fieldKey] === 'string' && edits[fieldKey] !== '') manualEditCount++
    }
  }

  const getStatusColor = (status) => {
    if (status === 'ai_filled') return '#10B981'
    if (status === 'requires_check') return '#F59E0B'
    return '#6B7280'
  }

  const renderStatusBanner = (status) => {
    return status === 'ai_filled' ? (
      <div style={{ background: '#052e16', border: '1px solid #166534', color: '#4ade80', padding: '8px 12px', borderRadius: '6px', fontSize: '12px', marginBottom: '16px' }}>
        AI自動入力済み
      </div>
    ) : status === 'requires_check' ? (
      <div style={{ background: '#1c1007', border: '1px solid #92400e', color: '#fbbf24', padding: '8px 12px', borderRadius: '6px', fontSize: '12px', marginBottom: '16px' }}>
        要確認：内容をご確認ください
      </div>
    ) : (
      <div style={{ background: '#1f1f1f', border: '1px solid #374151', color: '#9ca3af', padding: '8px 12px', borderRadius: '6px', fontSize: '12px', marginBottom: '16px' }}>
        宅建士記入欄：AIでは入力できません
      </div>
    )
  }

  // 値は自由テキスト（文字列）か、選択肢フィールドの { value, note } のどちらか。
  // 表示だけ label に読み替え、draft が持つ値は value のまま（Excel転記で使うため）。
  const renderFieldValue = (value, options) => {
    if (value !== null && value !== undefined && typeof value === 'object') {
      const selected = value.value
      const note = value.note
      return (
        <div>
          {typeof selected === 'string' && selected !== '' ? (
            <div style={{ fontSize: '14px', color: '#E2E8F0', whiteSpace: 'pre-wrap' }}>{optionLabel(options, selected)}</div>
          ) : (
            <div style={{ fontSize: '14px', color: '#64748B' }}>判定不可</div>
          )}
          {typeof note === 'string' && note !== '' ? (
            <div style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>{note}</div>
          ) : null}
        </div>
      )
    }
    if (value !== null && value !== undefined && value !== '') {
      return <div style={{ fontSize: '14px', color: '#E2E8F0', whiteSpace: 'pre-wrap' }}>{value}</div>
    }
    return <div style={{ fontSize: '14px', color: '#475569' }}>生成中...</div>
  }

  // 既存の入力欄（チャット欄）と同じ見た目に揃える
  const fieldInputStyle = {
    width: '100%',
    boxSizing: 'border-box',
    fontSize: '16px',
    fontWeight: 400,
    background: '#111827',
    border: '1px solid #1E293B',
    color: '#E2E8F0',
    padding: '8px 10px',
    borderRadius: '6px',
    outline: 'none',
    marginTop: '10px',
  }

  // 宅建士が一覧しながら埋められるよう、入力欄は常時表示する（編集モードは作らない）
  // borderColor を渡したときだけ枠線の色を変える（渡さなければ今までの枠線）
  const renderFieldInput = (categoryKey, field, borderColor) => {
    const resolved = getFieldValue(categoryKey, field.key)
    const current = resolved === null || resolved === undefined ? '' : String(resolved)
    const hasOptions = Array.isArray(field.options) && field.options.length > 0
    const inputStyle = borderColor ? Object.assign({}, fieldInputStyle, { border: '1px solid ' + borderColor }) : fieldInputStyle

    return hasOptions ? (
      <select
        value={current}
        onChange={e => updateManualEdit(categoryKey, field.key, e.target.value)}
        style={inputStyle}
      >
        <option value="">未入力</option>
        {field.options.map(o => {
          const optValue = typeof o === 'string' ? o : o.value
          const optLabel = typeof o === 'string' ? o : (o.label || o.value)
          return (
            <option key={optValue} value={optValue}>{optLabel}</option>
          )
        })}
      </select>
    ) : (
      <input
        type="text"
        value={current}
        onChange={e => updateManualEdit(categoryKey, field.key, e.target.value)}
        style={inputStyle}
      />
    )
  }

  // 項目カードの色（見た目だけ）。修正したことがある → 青、値がない → グレー（枠線は今まで通り）、
  // AIのメモ（note がない項目は値そのもの）に要確認の言葉がある → オレンジ、それ以外 → 緑
  const FIELD_CHECK_WORDS = ['要確認', '確認が必要', '確認してください', '推定', '不明', '判定不可', '確認できない', '確認不可']
  const hasFieldCheckWord = (text) => {
    if (typeof text !== 'string' || text === '') return false
    return FIELD_CHECK_WORDS.some(w => text.indexOf(w) !== -1)
  }
  // 優先順位：修正済（青）＞ 値なし（グレー）＞ 参考重説（紫）＞ 要確認（オレンジ）＞ AI入力済（緑）
  const getFieldColor = (categoryKey, fieldKey, rawValue) => {
    const touched = touchedFields[categoryKey]
    if (touched && touched[fieldKey] === true) return '#3B82F6'
    const isObject = rawValue !== null && rawValue !== undefined && typeof rawValue === 'object'
    const value = isObject ? rawValue.value : rawValue
    if (value === null || value === undefined || String(value).trim() === '') return null
    // note が「【参考重説より】」で始まる項目は、参考重説から写した値
    if (isObject && typeof rawValue.note === 'string' && rawValue.note.trim().indexOf('【参考重説より】') === 0) return '#A855F7'
    const checkText = isObject ? rawValue.note : String(value)
    if (hasFieldCheckWord(checkText)) return '#F59E0B'
    return '#10B981'
  }

  const renderField = (categoryKey, field) => {
    const section = draft ? draft[categoryKey] : null
    const rawValue = section && typeof section === 'object' ? section[field.key] : null
    const manual = isManualField(categoryKey, field.key)
    const manualText = manual ? manualEdits[categoryKey][field.key] : ''
    const fieldColor = getFieldColor(categoryKey, field.key, rawValue)

    return (
      <div style={{ background: '#111827', border: '1px solid #1E293B', borderRadius: '8px', padding: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: fieldColor || '#6B7280', display: 'inline-block', flexShrink: 0 }} />
          <div style={{ fontSize: '12px', color: '#E5E7EB', fontWeight: '500' }}>{field.label}</div>
        </div>
        {manual ? (
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '14px', color: '#E2E8F0' }}>{optionLabel(field.options, manualText)}</span>
            <span style={{ fontSize: '11px', color: '#6B7280' }}>宅建士入力</span>
          </div>
        ) : (
          renderFieldValue(rawValue, field.options)
        )}
        {renderFieldInput(categoryKey, field, fieldColor)}
      </div>
    )
  }

  const renderCaution = (caution) => {
    return caution !== null && caution !== undefined ? (
      <div style={{ background: '#1C1A0A', border: '1px solid #92400E', borderRadius: '6px', padding: '12px', marginTop: '12px' }}>
        <span style={{ fontSize: '12px', color: '#FCD34D' }}>※ {caution}</span>
      </div>
    ) : null
  }

  // 生成の進み具合の帯。g1 の失敗で作り直しが止まった場合は regenError を出すので、ここでは出さない。
  const renderProgressBanner = () => {
    if (progressTotal === 0 || regenError !== '') return null
    if (progressDone < progressTotal) {
      return (
        <div style={{ background: '#1a1505', border: '1px solid #D4AF37', color: '#D4AF37', padding: '8px 12px', borderRadius: '6px', fontSize: '12px', marginBottom: '16px' }}>
          AIが書類を読み取り中です（{progressDone}/{progressTotal}）… 完了までこのままお待ちください{retryingGroup !== '' ? '（読み直しています）' : ''}
        </div>
      )
    }
    if (failedGroups.length > 0) {
      const failedLabels = GROUPS.filter(g => failedGroups.indexOf(g.id) !== -1).map(g => g.label).join('、')
      return (
        <div style={{ background: '#1c1007', border: '1px solid #92400e', color: '#fbbf24', padding: '8px 12px', borderRadius: '6px', fontSize: '12px', marginBottom: '16px' }}>
          一部のカテゴリの読み取りに失敗しました（{failedLabels}）。「この内容で作り直す」をお試しください
        </div>
      )
    }
    return doneBannerClosed ? null : (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', background: '#052e16', border: '1px solid #166534', color: '#4ade80', padding: '8px 12px', borderRadius: '6px', fontSize: '12px', marginBottom: '16px' }}>
        <span>AIの読み取りが完了しました。各項目の内容をご確認ください</span>
        <button
          onClick={() => setDoneBannerClosed(true)}
          aria-label="閉じる"
          style={{ background: 'transparent', border: 'none', color: '#4ade80', cursor: 'pointer', padding: '0', display: 'flex', alignItems: 'center' }}
        >
          <X size={14} />
        </button>
      </div>
    )
  }

  const renderSection = () => {
    const item = menuItems[activeItem]
    if (!item) return null
    const section = draft ? draft[item.key] : null

    return (
      <div>
        {renderProgressBanner()}
        <div style={{ fontSize: '20px', fontWeight: '500', marginBottom: '16px', color: '#E2E8F0' }}>{item.label}</div>
        {section ? renderStatusBanner(section.status) : null}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          {item.fields.map(f => (
            <div key={f.key}>
              {renderField(item.key, f)}
            </div>
          ))}
        </div>
        {section ? renderCaution(section.caution) : null}
      </div>
    )
  }

  // セッション確認中は入力画面もログイン案内も出さない（ちらつき防止）
  if (screen === 'input' && authChecking) return null

  if (screen === 'input' && !user) {
    return (
      <div style={{ background: '#0A0F1E', minHeight: '100vh', color: '#E2E8F0' }}>
        <div style={{ maxWidth: '640px', margin: '0 auto', padding: '40px 20px' }}>
          <div style={{ textAlign: 'center' }}>
            <img src="/logo.png" alt="logo" style={{ width: '140px', marginBottom: '16px' }} />
            <div style={{ fontSize: '28px', fontWeight: '500', color: '#E2E8F0' }}>AI重説ドラフト支援</div>
            <div style={{ fontSize: '13px', color: '#64748B', marginTop: '24px', lineHeight: '1.8' }}>
              ご利用にはHouse-AIへのログインが必要です。無料でお試しいただけます。
            </div>
            <button
              onClick={() => { window.location.href = '/login' }}
              style={{ background: '#c9a84c', color: '#0A0F1E', fontSize: '15px', fontWeight: '500', padding: '14px 32px', borderRadius: '8px', border: 'none', cursor: 'pointer', marginTop: '32px' }}
            >
              ログインする
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (screen === 'input') {
    return (
      <div style={{ background: '#0A0F1E', minHeight: '100vh', color: '#E2E8F0' }}>
        <div style={{ maxWidth: '640px', margin: '0 auto', padding: '40px 20px' }}>
          <div style={{ textAlign: 'center' }}>
            <img src="/logo.png" alt="logo" style={{ width: '140px', marginBottom: '16px' }} />
            <div style={{ fontSize: '28px', fontWeight: '500', color: '#E2E8F0' }}>AI重説ドラフト支援</div>
            <div style={{ fontSize: '13px', color: '#64748B', marginBottom: '40px' }}>重説作成を2〜4時間から30分に</div>
          </div>

          <div style={{ marginBottom: '24px' }}>
            <div style={{ fontSize: '12px', color: '#94A3B8', marginBottom: '6px' }}>物件所在地</div>
            <input
              type="text"
              value={address}
              onChange={e => setAddress(e.target.value)}
              placeholder="例：東京都中央区〇〇"
              style={{ fontSize: '16px', background: '#111827', border: '1px solid #1E293B', color: '#E2E8F0', padding: '12px 16px', borderRadius: '8px', width: '100%', boxSizing: 'border-box', outline: 'none' }}
            />
          </div>

          <div style={{ marginBottom: '24px' }}>
            <div style={{ fontSize: '12px', color: '#94A3B8', marginBottom: '6px' }}>物件種別</div>
            <div style={{ display: 'flex', gap: '8px' }}>
              {['戸建', 'マンション', '土地'].map(type => (
                <button
                  key={type}
                  onClick={() => setPropertyType(type)}
                  style={{
                    fontSize: '13px',
                    padding: '8px 20px',
                    borderRadius: '20px',
                    cursor: 'pointer',
                    background: propertyType === type ? '#D4AF37' : '#111827',
                    color: propertyType === type ? '#0A0F1E' : '#64748B',
                    border: propertyType === type ? 'none' : '1px solid #1E293B',
                    fontWeight: '400',
                  }}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div style={{ marginBottom: '24px' }}>
            <div style={{ fontSize: '12px', color: '#94A3B8', marginBottom: '6px' }}>築年数</div>
            <input
              type="text"
              value={ageYears}
              onChange={e => setAgeYears(e.target.value)}
              placeholder="例：築35年、または西暦1989年築"
              style={{ fontSize: '16px', background: '#111827', border: '1px solid #1E293B', color: '#E2E8F0', padding: '12px 16px', borderRadius: '8px', width: '100%', boxSizing: 'border-box', outline: 'none' }}
            />
          </div>

          <div style={{ marginBottom: '24px' }}>
            <div style={{ fontSize: '12px', color: '#94A3B8', marginBottom: '4px' }}>書類アップロード（最大50ファイル）</div>
            <div style={{ fontSize: '11px', color: '#475569', marginBottom: '8px' }}>登記簿・公図・測量図・ハザードマップ・都市計画情報など（PDF・画像・iPhoneの写真（HEIC）に対応）</div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,image/jpeg,image/png,image/webp,.heic,.heif,image/heic,image/heif"
              multiple
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
            <input
              ref={addFileInputRef}
              type="file"
              accept=".pdf,image/jpeg,image/png,image/webp,.heic,.heif,image/heic,image/heif"
              multiple
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
            {pdfs.length === 0 ? (
              <div
                onClick={() => fileInputRef.current ? fileInputRef.current.click() : null}
                style={{ border: '2px dashed #1E293B', borderRadius: '12px', padding: '32px', textAlign: 'center', cursor: 'pointer' }}
              >
                <div style={{ fontSize: '14px', color: '#475569' }}>{fileProcessing ? (fileConverting ? '写真を変換中...' : '処理中...') : 'PDF・画像をアップロード'}</div>
              </div>
            ) : (
              <div>
                {pdfs.map((file, index) => (
                  <div key={index} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: '#111827', borderRadius: '6px', marginBottom: '4px' }}>
                    <span style={{ fontSize: '13px', color: '#E2E8F0' }}>
                      {file.name}
                      <span style={{ fontSize: '11px', color: '#64748B', marginLeft: '6px' }}>
                        {Array.isArray(file.pages) ? 'PDF（画像化・' + file.pages.length + 'ページ）' : file.mediaType === 'application/pdf' ? 'PDF' : '画像'}
                      </span>
                    </span>
                    <button
                      onClick={() => removeFile(index)}
                      style={isBeta && serverGenerating ? { color: '#EF4444', background: 'transparent', border: 'none', cursor: 'not-allowed', fontSize: '14px', opacity: 0.4 } : { color: '#EF4444', background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '14px' }}
                    >
                      ×
                    </button>
                  </div>
                ))}
                {pdfs.length + refPdfs.length < MAX_FILE_COUNT ? (
                  <button
                    onClick={() => addFileInputRef.current ? addFileInputRef.current.click() : null}
                    disabled={fileProcessing}
                    style={{ background: 'transparent', border: '1px dashed #475569', color: '#64748B', padding: '8px', width: '100%', borderRadius: '6px', cursor: fileProcessing ? 'not-allowed' : 'pointer', fontSize: '13px', marginTop: '8px', opacity: fileProcessing ? 0.5 : 1 }}
                  >
                    {fileProcessing ? (fileConverting ? '写真を変換中...' : '処理中...') : `+ 書類を追加（${pdfs.length + refPdfs.length}/${MAX_FILE_COUNT}）`}
                  </button>
                ) : null}
              </div>
            )}
            {fileError ? (
              <div style={{ fontSize: '12px', color: '#EF4444', marginTop: '8px' }}>{fileError}</div>
            ) : null}
          </div>

          {propertyType === 'マンション' ? (
            <div style={{ marginBottom: '24px' }}>
              <div style={{ fontSize: '12px', color: '#94A3B8', marginBottom: '4px' }}>参考重説（任意）</div>
              <div style={{ fontSize: '11px', color: '#475569', marginBottom: '8px' }}>同じマンションの過去の重要事項説明書（PDF・画像）を入れると、今回の書類に記載がない項目を写します。</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', marginBottom: '8px' }}>
                {[
                  { value: 'same_room', label: '同じ部屋の過去の重説' },
                  { value: 'other_room', label: '同じマンションの別の部屋の重説' },
                ].map(opt => (
                  <label key={opt.value} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: referenceMode === opt.value ? '#E2E8F0' : '#64748B', cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="referenceMode"
                      value={opt.value}
                      checked={referenceMode === opt.value}
                      onChange={() => setReferenceMode(opt.value)}
                      style={{ fontSize: '16px', accentColor: '#D4AF37', margin: 0, cursor: 'pointer' }}
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
              <input
                ref={refFileInputRef}
                type="file"
                accept=".pdf,image/jpeg,image/png,image/webp,.heic,.heif,image/heic,image/heif"
                multiple
                style={{ display: 'none' }}
                onChange={e => handleFileChange(e, 'reference')}
              />
              {refPdfs.map((file, index) => (
                <div key={index} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: '#111827', borderRadius: '6px', marginBottom: '4px' }}>
                  <span style={{ fontSize: '13px', color: '#E2E8F0' }}>
                    {file.name}
                    <span style={{ fontSize: '11px', color: '#64748B', marginLeft: '6px' }}>
                      {Array.isArray(file.pages) ? (file.mediaType === 'application/pdf' ? 'PDF（画像化・' : '画像（左右に分割・') + file.pages.length + '枚）' : file.mediaType === 'application/pdf' ? 'PDF' : '画像'}
                    </span>
                  </span>
                  <button
                    onClick={() => removeReferenceFile(index)}
                    style={isBeta && serverGenerating ? { color: '#EF4444', background: 'transparent', border: 'none', cursor: 'not-allowed', fontSize: '14px', opacity: 0.4 } : { color: '#EF4444', background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '14px' }}
                  >
                    ×
                  </button>
                </div>
              ))}
              {pdfs.length + refPdfs.length < MAX_FILE_COUNT ? (
                <button
                  onClick={() => refFileInputRef.current ? refFileInputRef.current.click() : null}
                  disabled={fileProcessing}
                  style={{ background: 'transparent', border: '1px dashed #475569', color: '#64748B', padding: '8px', width: '100%', borderRadius: '6px', cursor: fileProcessing ? 'not-allowed' : 'pointer', fontSize: '13px', marginTop: refPdfs.length > 0 ? '8px' : '0', opacity: fileProcessing ? 0.5 : 1 }}
                >
                  {fileProcessing ? (fileConverting ? '写真を変換中...' : '処理中...') : '+ 参考重説を追加'}
                </button>
              ) : null}
              {refFileError ? (
                <div style={{ fontSize: '12px', color: '#EF4444', marginTop: '8px' }}>{refFileError}</div>
              ) : null}
            </div>
          ) : null}

          <div style={{ background: '#0D1117', border: '1px solid #1E293B', borderRadius: '8px', padding: '16px', marginTop: '24px' }}>
            <div style={{ fontSize: '12px', color: '#64748B' }}>AIが入力可能な項目を自動入力し、確認が必要な項目にフラグを立てます。</div>
            <div style={{ fontSize: '12px', color: '#92400E', marginTop: '4px' }}>宅建士による最終確認・署名は必ず行ってください。</div>
          </div>

          {apiError ? (
            <div style={{ marginTop: '16px' }}>
              <div style={{ fontSize: '12px', color: '#EF4444' }}>{apiError}</div>
              {apiNeedLogin ? (
                <button
                  onClick={() => { window.location.href = '/login' }}
                  style={{ background: '#c9a84c', color: '#0A0F1E', fontSize: '13px', fontWeight: '500', padding: '8px 20px', borderRadius: '6px', border: 'none', cursor: 'pointer', marginTop: '8px' }}
                >
                  ログインする
                </button>
              ) : null}
            </div>
          ) : null}

          <button
            onClick={() => {
              // 書類・参考重説の読み込み中は開始しない（読み込みが終わる前の一覧で送ってしまうため）
              if (address && propertyType && !fileProcessing) {
                apiCalledRef.current = false
                setApiError('')
                setApiNeedLogin(false)
                // 入力画面からの生成は毎回新しい runId を発行する
                setRunId(crypto.randomUUID())
                // 新規生成なので手入力もリセットする（作り直しでは保持する）
                setManualEdits({})
                setTouchedFields({})
                // 書類のアップロード先のフォルダも作り直す（追加済みの書類は、それぞれの path をそのまま使う）
                setUploadId(crypto.randomUUID())
                // 物件ごとに違う転記用の入力も戻す（取引態様・建物の種類・自社情報・宅建士の選択・文例集は戻さない）
                setAttachmentEdits(null)
                setCoverExplainDate('')
                setCoverBuyerName('')
                setCoverSellerAddress(null)
                setCoverSellerName(null)
                setExportResult(null)
                setLogIndex(0)
                setScreen('analyzing')
              }
            }}
            style={{
              background: '#D4AF37',
              color: '#0A0F1E',
              fontSize: '15px',
              fontWeight: '500',
              padding: '14px',
              width: '100%',
              borderRadius: '8px',
              border: 'none',
              cursor: 'pointer',
              marginTop: '24px',
              opacity: address && propertyType && !fileProcessing ? 1 : 0.4,
              pointerEvents: address && propertyType && !fileProcessing ? 'auto' : 'none',
            }}
          >
            {fileProcessing ? '書類を読み込み中です…' : 'AI重説ドラフト生成を開始する'}
          </button>

          {isBeta && (recentError || (recentRuns && recentRuns.length > 0)) ? (
            <div style={{ marginTop: '32px', textAlign: 'left' }}>
              <div style={{ fontSize: '12px', color: '#64748B', marginBottom: '8px' }}>最近の生成</div>
              {recentError ? (
                <div style={{ fontSize: '11px', color: '#EF4444' }}>最近の生成を読み込めませんでした</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {recentRuns.map(run => {
                    const label = recentStatusLabel(run)
                    return (
                      <button
                        key={run.runId}
                        type="button"
                        onClick={() => openRecentRun(run.runId)}
                        style={{ display: 'flex', alignItems: 'center', gap: '12px', width: '100%', boxSizing: 'border-box', textAlign: 'left', background: '#111827', border: '1px solid #1E293B', borderRadius: '8px', padding: '10px 12px', cursor: 'pointer', color: '#E2E8F0', fontFamily: 'inherit' }}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '13px', fontWeight: '400', color: '#E2E8F0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{run.address || '（住所なし）'}</div>
                          <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>{run.propertyType ? run.propertyType + ' ・ ' : ''}{formatJstShort(run.created_at)}</div>
                        </div>
                        <span style={{ fontSize: '11px', color: label.color, border: '1px solid ' + label.color, borderRadius: '4px', padding: '2px 6px', whiteSpace: 'nowrap', flexShrink: 0 }}>{label.label}</span>
                        <ChevronRight size={16} color="#64748B" style={{ flexShrink: 0 }} />
                      </button>
                    )
                  })}
                </div>
              )}
              {recentError ? null : (
                <div style={{ fontSize: '13px', fontWeight: '400', color: '#64748B', marginTop: '8px', lineHeight: '1.6' }}>下書きと書類は、最後に使った日から30日で自動的に消えます。Excel はダウンロードして保存してください。</div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    )
  }

  if (screen === 'analyzing') {
    return (
      <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: '#0A0F1E', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <style>{`
          @keyframes prodocs-breathe {
            0%, 100% { transform: scale(1); opacity: 0.8; }
            50% { transform: scale(1.08); opacity: 1; }
          }
          @keyframes prodocs-glow {
            0%, 100% { filter: drop-shadow(0 0 8px rgba(212,175,55,0.3)); }
            50% { filter: drop-shadow(0 0 20px rgba(212,175,55,0.7)); }
          }
        `}</style>
        <img
          src="/favicon.png"
          alt="loading"
          style={{ width: '64px', marginBottom: '32px', animation: 'prodocs-breathe 2s ease-in-out infinite, prodocs-glow 2s ease-in-out infinite', borderRadius: '50%' }}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '240px' }}>
          {logs.map((log, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px', opacity: i <= logIndex ? 1 : 0.2 }}>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                {i < logIndex ? (
                  <circle cx="7" cy="7" r="7" fill="#10B981" />
                ) : i === logIndex ? (
                  <circle cx="7" cy="7" r="7" fill="#D4AF37" />
                ) : (
                  <circle cx="7" cy="7" r="7" fill="#1E293B" />
                )}
                {i < logIndex ? (
                  <path d="M4 7L6 9L10 5" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                ) : null}
              </svg>
              <span style={{ fontSize: '13px', color: i < logIndex ? '#10B981' : i === logIndex ? '#D4AF37' : '#64748B' }}>{log}</span>
            </div>
          ))}
        </div>
      </div>
    )
  }

  // 件数と合計サイズは、書類と参考重説を合わせて数える
  let totalPdfBytes = 0
  for (const f of pdfs.concat(refPdfs)) {
    totalPdfBytes = totalPdfBytes + f.bytes
  }
  const totalFileCount = pdfs.length + refPdfs.length
  const isOverLimit = totalFileCount > MAX_FILE_COUNT || totalPdfBytes > MAX_TOTAL_FILE_BYTES

  if (screen === 'draft') {
    return (
      <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', background: '#0A0F1E' }}>
        {referenceNoticeOpen ? (
          // 参考重説を使った生成のあとの注意。背景のクリックや Esc では閉じず、「確認しました」でだけ閉じる
          <div style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0, 0, 0, 0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
            <div role="dialog" aria-modal="true" style={{ background: '#111827', border: '1px solid #1E293B', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '100%', boxSizing: 'border-box', boxShadow: '0 0 30px rgba(201, 168, 76, 0.15)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#A855F7', display: 'inline-block', flexShrink: 0 }} />
                <div style={{ fontSize: '16px', fontWeight: '500', color: '#E2E8F0' }}>参考重説から転記した内容について</div>
              </div>
              <div style={{ fontSize: '14px', color: '#CBD5E1', lineHeight: '1.8', marginBottom: '12px' }}>
                参考重説は過去に作成された書類のため、現在の内容と異なっている可能性があります。管理規約の改定、管理費・修繕積立金の変更、法令の改正、登記内容の変更などにより、状況が変わっていることが少なくありません。
              </div>
              <div style={{ fontSize: '14px', color: '#CBD5E1', lineHeight: '1.8', marginBottom: '20px' }}>
                紫色のドットが付いた項目は、参考重説から写した内容です。必ず最新の資料（登記事項証明書・重要事項調査報告書・管理規約・役所調査の結果など）と照らし合わせ、宅建士が確認・修正してください。
              </div>
              <button
                onClick={() => setReferenceNoticeOpen(false)}
                style={{ background: '#c9a84c', color: '#0A0F1E', fontSize: '14px', fontWeight: '500', padding: '10px 24px', width: '100%', borderRadius: '6px', border: 'none', cursor: 'pointer' }}
              >
                確認しました
              </button>
            </div>
          </div>
        ) : null}
        <div style={{ width: '30%', minWidth: '260px', background: '#0D1117', borderRight: '1px solid #1E293B', display: 'flex', flexDirection: 'column', overflowY: 'auto' }}>
          <div style={{ padding: '16px', borderBottom: '1px solid #1E293B' }}>
            <button
              onClick={() => setScreen('input')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', minHeight: '40px', marginBottom: '12px', background: 'transparent', border: '1px solid #1E293B', color: '#E2E8F0', fontSize: '13px', cursor: 'pointer', borderRadius: '6px', padding: '8px 12px', lineHeight: '1', fontWeight: '400', fontFamily: 'inherit', whiteSpace: 'nowrap' }}
            >
              <ArrowLeft size={16} color="#E2E8F0" />
              入力画面に戻る
            </button>
            <div style={{ fontSize: '12px', color: '#D4AF37' }}>AI重説ドラフト</div>
            <div style={{ fontSize: '11px', color: '#64748B', marginTop: '4px' }}>{address}</div>
            {isBeta && editsSaveError ? (
              <div style={{ fontSize: '11px', color: '#EF4444', marginTop: '6px' }}>手入力を保存できませんでした。通信を確認してください</div>
            ) : null}
          </div>

          {draft ? (
            <div style={{ padding: '12px 16px', borderBottom: '1px solid #1E293B' }}>
              <div style={{ fontSize: '11px', color: '#94A3B8' }}>総合信頼度 {draft.meta.confidence}%</div>
              <div style={{ background: '#1E293B', height: '4px', borderRadius: '2px', marginTop: '6px' }}>
                <div style={{ background: '#D4AF37', width: `${draft.meta.confidence}%`, height: '100%', borderRadius: '2px' }} />
              </div>
              {progressTotal > 0 && progressDone < progressTotal ? (
                <div style={{ fontSize: '11px', color: '#64748B', marginTop: '6px' }}>生成中 {progressDone}/{progressTotal}</div>
              ) : null}
            </div>
          ) : null}

          <div style={{ padding: '8px 16px', borderBottom: '1px solid #1E293B', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '10px', color: '#10B981' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#10B981', display: 'inline-block' }} />
              AI入力済
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '10px', color: '#F59E0B' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#F59E0B', display: 'inline-block' }} />
              要確認
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '10px', color: '#6B7280' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#6B7280', display: 'inline-block' }} />
              宅建士記入
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '10px', color: '#3B82F6' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#3B82F6', display: 'inline-block' }} />
              修正済
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '10px', color: '#A855F7' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#A855F7', display: 'inline-block' }} />
              参考重説
            </span>
          </div>

          <div
            onClick={() => setMenuCollapsed(prev => !prev)}
            style={{ padding: '8px 16px', borderBottom: '1px solid #1E293B', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', userSelect: 'none' }}
          >
            <span style={{ fontSize: '11px', color: '#94A3B8' }}>書類カテゴリ</span>
            {menuCollapsed ? <ChevronDown size={14} color="#D4AF37" /> : <ChevronUp size={14} color="#D4AF37" />}
          </div>

          {menuCollapsed ? null : (
            <div style={{ overflowY: 'auto' }}>
              {menuItems.map((item, i) => {
                const sectionData = draft ? draft[item.key] : null
                const status = sectionData ? sectionData.status : null
                // 手入力が1つでもあれば「修正済」の色（青）を優先する
                const dotColor = hasManualInCategory(item.key) ? '#3B82F6' : getStatusColor(status)
                return (
                  <div
                    key={item.key}
                    onClick={() => setActiveItem(i)}
                    style={{
                      padding: '12px 16px',
                      cursor: 'pointer',
                      borderBottom: '1px solid #0F172A',
                      background: activeItem === i ? '#1E293B' : 'transparent',
                      borderLeft: activeItem === i ? '2px solid #D4AF37' : '2px solid transparent',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ fontSize: '13px', color: '#E2E8F0' }}>{item.label}</span>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: dotColor, display: 'inline-block', flexShrink: 0 }} />
                  </div>
                )
              })}
            </div>
          )}

          <div style={{ padding: '12px 16px', borderTop: '1px solid #1E293B' }}>
            <div style={{ fontSize: '10px', color: '#475569' }}>※本ドラフトは参考資料です</div>
            <div style={{ fontSize: '10px', color: '#92400E', marginTop: '2px' }}>宅建士の最終確認が必要です</div>
          </div>

          <div style={{ padding: '12px', borderTop: '1px solid #1E293B', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            {chatMessages.length > 0 ? (
              <div style={{ flex: 1, minHeight: '240px', overflowY: 'auto', marginBottom: '8px' }}>
                {chatMessages.map((msg, i) => (
                  <div key={i} style={{ marginBottom: '6px' }}>
                    <div style={{ fontSize: '10px', color: msg.role === 'user' ? '#D4AF37' : '#64748B', marginBottom: '2px' }}>
                      {msg.role === 'user' ? 'あなた' : 'AI'}
                    </div>
                    <div style={{ fontSize: '15px', lineHeight: '1.6', color: '#E2E8F0', whiteSpace: 'pre-wrap' }}>
                      {msg.role === 'assistant' ? formatChatText(msg.content) : msg.content}
                    </div>
                  </div>
                ))}
                {chatLoading ? <div style={{ fontSize: '12px', color: '#64748B' }}>解析中...</div> : null}
                <div ref={chatEndRef} />
              </div>
            ) : null}
            <div style={{ marginBottom: '12px' }}>
              {manualEditCount > 0 ? (
                <div style={{ fontSize: '11px', color: '#64748B', marginBottom: '6px' }}>宅建士入力 {manualEditCount}件</div>
              ) : null}
              <div style={{ fontSize: '11px', color: '#94A3B8', marginBottom: '6px' }}>参考書類</div>
              <input
                ref={regenFileInputRef}
                type="file"
                accept=".pdf,image/jpeg,image/png,image/webp,.heic,.heif,image/heic,image/heif"
                multiple
                style={{ display: 'none' }}
                onChange={handleFileChange}
              />
              {pdfs.length > 0 ? (
                <div>
                  {pdfs.map((file, index) => (
                    <div key={index} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: '#111827', borderRadius: '6px', marginBottom: '4px' }}>
                      <span style={{ fontSize: '13px', color: '#E2E8F0' }}>
                        {file.name}
                        <span style={{ fontSize: '11px', color: '#64748B', marginLeft: '6px' }}>
                          {Array.isArray(file.pages) ? 'PDF（画像化・' + file.pages.length + 'ページ）' : file.mediaType === 'application/pdf' ? 'PDF' : '画像'}
                        </span>
                      </span>
                      <button
                        onClick={() => removeFile(index)}
                        style={isBeta && serverGenerating ? { color: '#EF4444', background: 'transparent', border: 'none', cursor: 'not-allowed', fontSize: '14px', opacity: 0.4 } : { color: '#EF4444', background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '14px' }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: '11px', color: '#475569', marginBottom: '4px' }}>まだ書類はありません</div>
              )}
              {propertyType === 'マンション' && refPdfs.length > 0 ? (
                <div style={{ marginTop: '8px' }}>
                  <div style={{ fontSize: '11px', color: '#A855F7', marginBottom: '6px' }}>
                    {'参考重説（' + (referenceMode === 'same_room' ? '同じ部屋の過去の重説' : '同じマンションの別の部屋の重説') + '）'}
                  </div>
                  {refPdfs.map((file, index) => (
                    <div key={index} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: '#111827', borderRadius: '6px', marginBottom: '4px' }}>
                      <span style={{ fontSize: '13px', color: '#E2E8F0' }}>
                        {file.name}
                        <span style={{ fontSize: '11px', color: '#64748B', marginLeft: '6px' }}>
                          {Array.isArray(file.pages) ? (file.mediaType === 'application/pdf' ? 'PDF（画像化・' : '画像（左右に分割・') + file.pages.length + '枚）' : file.mediaType === 'application/pdf' ? 'PDF' : '画像'}
                        </span>
                      </span>
                      <button
                        onClick={() => removeReferenceFile(index)}
                        style={isBeta && serverGenerating ? { color: '#EF4444', background: 'transparent', border: 'none', cursor: 'not-allowed', fontSize: '14px', opacity: 0.4 } : { color: '#EF4444', background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '14px' }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
              <div style={{ fontSize: '11px', color: isOverLimit ? '#EF4444' : '#64748B', marginTop: '4px' }}>
                合計 {formatMb(totalPdfBytes)} / 20MB（{totalFileCount}/{MAX_FILE_COUNT}ファイル）
              </div>
              {fileError ? (
                <div style={{ fontSize: '12px', color: '#EF4444', marginTop: '4px' }}>{fileError}</div>
              ) : null}
              {regenError ? (
                <div style={{ marginTop: '4px' }}>
                  <div style={{ fontSize: '12px', color: '#EF4444' }}>{regenError}</div>
                  {regenNeedLogin ? (
                    <button
                      onClick={() => { window.location.href = '/login' }}
                      style={{ background: '#c9a84c', color: '#0A0F1E', fontSize: '13px', fontWeight: '500', padding: '6px 16px', borderRadius: '6px', border: 'none', cursor: 'pointer', marginTop: '6px' }}
                    >
                      ログインする
                    </button>
                  ) : null}
                </div>
              ) : null}
              <div style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
                <button
                  onClick={() => regenFileInputRef.current ? regenFileInputRef.current.click() : null}
                  disabled={totalFileCount >= MAX_FILE_COUNT || fileProcessing}
                  style={{ flex: 1, background: 'transparent', border: '1px dashed #475569', color: '#64748B', padding: '8px', borderRadius: '6px', cursor: totalFileCount >= MAX_FILE_COUNT || fileProcessing ? 'not-allowed' : 'pointer', fontSize: '13px', fontWeight: '400', opacity: totalFileCount >= MAX_FILE_COUNT || fileProcessing ? 0.5 : 1 }}
                >
                  {fileProcessing ? (fileConverting ? '写真を変換中...' : '処理中...') : '書類を追加'}
                </button>
                <button
                  onClick={handleRegenerate}
                  disabled={regenLoading || isOverLimit || fileProcessing}
                  style={{ flex: 1, background: regenLoading || isOverLimit || fileProcessing ? '#1E293B' : '#c9a84c', color: regenLoading || isOverLimit || fileProcessing ? '#64748B' : '#0A0F1E', border: 'none', borderRadius: '6px', padding: '8px', fontSize: '13px', fontWeight: '500', cursor: regenLoading || isOverLimit || fileProcessing ? 'not-allowed' : 'pointer' }}
                >
                  {regenLoading ? '解析中...' : fileProcessing ? '書類を読み込み中です…' : 'この内容で作り直す'}
                </button>
              </div>
              <div style={{ fontSize: '11px', color: '#475569', marginTop: '6px' }}>作り直すたびに全ての書類を再解析します</div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <textarea
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                placeholder="書類の内容について質問する..."
                rows={3}
                style={{ fontSize: '16px', fontWeight: 400, background: '#111827', border: '1px solid #1E293B', color: '#E2E8F0', padding: '8px 12px', borderRadius: '6px', width: '100%', boxSizing: 'border-box', outline: 'none', resize: 'none' }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  onClick={handleChatSubmit}
                  style={{ background: '#c9a84c', color: '#0A0F1E', border: 'none', borderRadius: '6px', padding: '6px 18px', fontSize: '14px', fontWeight: '500', cursor: 'pointer' }}
                >
                  送信
                </button>
              </div>
            </div>
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '24px', background: '#0A0F1E' }}>
          {renderSection()}

          <div style={{ marginTop: '48px', paddingTop: '24px', borderTop: '1px solid #1E293B' }}>
            <div style={{ fontSize: '16px', fontWeight: '500', color: '#E2E8F0', marginBottom: '16px' }}>次のステップ</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ background: '#111827', border: '1px solid #1E293B', borderRadius: '8px', padding: '16px' }}>
                <div style={{ fontSize: '14px', fontWeight: '500', color: '#E2E8F0', marginBottom: '8px' }}>重説フォーマットに転記</div>
                {propertyType !== '土地' && propertyType !== '戸建' && propertyType !== 'マンション' ? (
                  <div style={{ fontSize: '12px', color: '#64748B', lineHeight: '1.8' }}>
                    現在この機能は『土地の売買・交換用』『土地建物の売買・交換用』『区分所有建物の売買・交換用』の書式に対応しています。
                  </div>
                ) : (
                <div>
                <div style={{ fontSize: '12px', color: '#64748B', lineHeight: '1.8', marginBottom: '12px' }}>
                  全宅連の{propertyType === '戸建' ? '『重要事項説明書（土地建物の売買・交換用）』' : propertyType === 'マンション' ? '『重要事項説明書（区分所有建物の売買・交換用）』' : '『重要事項説明書（土地の売買・交換用）』'}のExcelファイルをアップロードすると、AIが読み取った内容を転記します。書式は全宅連の会員ページからダウンロードしてください。
                </div>

                <input
                  ref={templateInputRef}
                  type="file"
                  accept=".xlsx"
                  style={{ display: 'none' }}
                  onChange={handleTemplateChange}
                />

                <div style={{ marginTop: '16px', marginBottom: '16px' }}>
                  <div style={{ fontSize: '13px', fontWeight: '500', color: '#E2E8F0', marginBottom: '12px' }}>添付書類</div>
                  {(ATTACHMENT_PRESETS[propertyType] || []).map(p => (
                    <label key={p.label} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px', color: '#E2E8F0', cursor: 'pointer', marginBottom: '8px' }}>
                      <input
                        type="checkbox"
                        checked={getAttachmentState().preset[p.label] === true}
                        onChange={() => toggleAttachmentPreset(p.label)}
                        style={{ fontSize: '16px', width: '18px', height: '18px', accentColor: '#c9a84c', cursor: 'pointer', flexShrink: 0 }}
                      />
                      {p.label}
                    </label>
                  ))}

                  <div style={Object.assign({}, coverLabelStyle, { marginTop: '12px' })}>その他の添付書類</div>
                  {getAttachmentState().extra.map(e => (
                    <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                      <input
                        type="checkbox"
                        checked={e.on === true}
                        onChange={() => updateAttachmentExtra(e.id, { on: e.on !== true })}
                        style={{ fontSize: '16px', width: '18px', height: '18px', accentColor: '#c9a84c', cursor: 'pointer', flexShrink: 0 }}
                      />
                      <input
                        type="text"
                        value={e.name}
                        onChange={ev => updateAttachmentExtra(e.id, { name: ev.target.value })}
                        placeholder="書類名"
                        style={Object.assign({}, coverInputStyle, { flex: 1, minWidth: 0, padding: '8px 12px' })}
                      />
                      <button
                        onClick={() => removeAttachmentExtra(e.id)}
                        style={{ background: 'transparent', border: '1px solid #7F1D1D', color: '#EF4444', padding: '4px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: '400', flexShrink: 0 }}
                      >
                        削除
                      </button>
                    </div>
                  ))}
                  {getAttachmentState().extra.length < (ATTACHMENT_EXTRA_LIMIT[propertyType] || 0) ? (
                    <button
                      onClick={addAttachmentExtra}
                      style={{ background: 'transparent', border: '1px dashed #475569', color: '#64748B', padding: '10px', width: '100%', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: '400' }}
                    >
                      書類を追加
                    </button>
                  ) : (
                    <div style={{ fontSize: '12px', color: getAttachmentState().extra.length > (ATTACHMENT_EXTRA_LIMIT[propertyType] || 0) ? '#FACC15' : '#64748B' }}>
                      {'その他の添付書類は' + (ATTACHMENT_EXTRA_LIMIT[propertyType] || 0) + '件まで転記できます' + (getAttachmentState().extra.length > (ATTACHMENT_EXTRA_LIMIT[propertyType] || 0) ? '（超えた分は転記されません）' : '')}
                    </div>
                  )}
                </div>

                <div style={{ marginTop: '16px', marginBottom: '16px' }}>
                  <div style={{ fontSize: '13px', fontWeight: '500', color: '#E2E8F0', marginBottom: '12px' }}>表紙の情報</div>
                  <div style={{ marginBottom: '12px' }}>
                    <div style={coverLabelStyle}>説明日</div>
                    <input
                      type="date"
                      value={coverExplainDate}
                      onChange={e => setCoverExplainDate(e.target.value)}
                      style={Object.assign({}, coverInputStyle, { colorScheme: 'dark' })}
                    />
                  </div>
                  {renderCoverText('買主の氏名', coverBuyerName, setCoverBuyerName, '例：山田 太郎')}
                  {renderCoverSelect('取引態様', coverDealType, setCoverDealType, ['媒介', '代理', '売主', '買主'])}
                  {propertyType === '戸建' ? renderCoverSelect('建物の種類', coverBuildingKind, setCoverBuildingKind, ['土地付建物', '借地権付建物']) : null}
                  {renderCoverText('売主の住所', currentSellerAddress(), setCoverSellerAddress, '登記簿の所有者の住所が自動で入ります')}
                  {renderCoverText('売主の氏名', currentSellerName(), setCoverSellerName, '登記簿の所有者の氏名が自動で入ります')}
                  <div style={{ marginBottom: '12px' }}>
                    <div style={coverLabelStyle}>説明をする宅建士</div>
                    {getAgents().length > 0 ? (
                      <select
                        value={String(selectedAgentIndex < getAgents().length ? selectedAgentIndex : 0)}
                        onChange={e => selectAgent(Number(e.target.value))}
                        style={coverInputStyle}
                      >
                        {getAgents().map((agent, i) => (
                          <option key={i} value={String(i)}>{agent && agent.agent_name ? agent.agent_name : '宅建士' + (i + 1) + '（氏名未入力）'}</option>
                        ))}
                      </select>
                    ) : (
                      <div style={{ fontSize: '12px', color: '#64748B' }}>下の自社情報で宅建士を登録してください</div>
                    )}
                  </div>

                  <div style={{ background: '#0D1117', border: '1px solid #1E293B', borderRadius: '8px', marginTop: '4px' }}>
                    <button
                      onClick={() => setCompanyOpen(!companyOpen)}
                      style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', background: 'transparent', border: 'none', color: '#E2E8F0', padding: '12px 16px', cursor: 'pointer', fontSize: '13px', fontWeight: '400', textAlign: 'left' }}
                    >
                      <span>自社情報（一度保存すれば次回から自動で入ります）</span>
                      {companyOpen ? <ChevronUp size={16} color="#64748B" /> : <ChevronDown size={16} color="#64748B" />}
                    </button>
                    {companyOpen ? (
                      <div style={{ padding: '0 16px 16px' }}>
                        {COMPANY_FIELDS.map(f => (
                          <div key={f.key}>
                            {renderCoverText(f.label, companyProfile[f.key] || '', (text) => updateCompanyField(f.key, text))}
                          </div>
                        ))}
                        <div style={{ marginBottom: '12px' }}>
                          <div style={coverLabelStyle}>保証協会の所属地方本部（名称と所在地）</div>
                          <textarea
                            rows={3}
                            value={companyProfile.guarantee_branch || ''}
                            onChange={e => updateCompanyField('guarantee_branch', e.target.value)}
                            placeholder={'例：公益社団法人 全国宅地建物取引業保証協会 埼玉本部\n埼玉県さいたま市浦和区東高砂町6番15号'}
                            style={Object.assign({}, coverInputStyle, { resize: 'vertical', fontFamily: 'inherit', lineHeight: '1.6' })}
                          />
                        </div>

                        <div style={{ fontSize: '13px', fontWeight: '500', color: '#E2E8F0', marginTop: '8px', marginBottom: '12px' }}>宅建士</div>
                        {getAgents().map((agent, i) => (
                          <div key={i} style={{ border: '1px solid #1E293B', borderRadius: '8px', padding: '12px', marginBottom: '12px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                              <span style={{ fontSize: '12px', color: '#94A3B8' }}>{'宅建士' + (i + 1)}</span>
                              <button
                                onClick={() => removeAgent(i)}
                                style={{ background: 'transparent', border: '1px solid #7F1D1D', color: '#EF4444', padding: '4px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: '400' }}
                              >
                                削除
                              </button>
                            </div>
                            {AGENT_FIELDS.map(f => (
                              <div key={f.key}>
                                {renderCoverText(f.label, (agent && agent[f.key]) || '', (text) => updateAgentField(i, f.key, text))}
                              </div>
                            ))}
                          </div>
                        ))}
                        <button
                          onClick={addAgent}
                          style={{ background: 'transparent', border: '1px dashed #475569', color: '#64748B', padding: '10px', width: '100%', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: '400', marginBottom: '12px' }}
                        >
                          宅建士を追加
                        </button>

                        <button
                          onClick={saveCompanyProfile}
                          style={{ background: '#c9a84c', color: '#0A0F1E', padding: '8px 20px', borderRadius: '6px', border: 'none', cursor: 'pointer', fontSize: '13px', fontWeight: '500' }}
                        >
                          保存
                        </button>
                        {companySaveMessage ? (
                          <div style={{ fontSize: '12px', color: companySaveMessage === '保存しました' ? '#4ade80' : '#EF4444', marginTop: '8px' }}>{companySaveMessage}</div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  <div style={{ background: '#0D1117', border: '1px solid #1E293B', borderRadius: '8px', marginTop: '12px' }}>
                    <button
                      onClick={() => { setPhrasesOpen(!phrasesOpen); setPhrasesResetConfirm(false) }}
                      style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', background: 'transparent', border: 'none', color: '#E2E8F0', padding: '12px 16px', cursor: 'pointer', fontSize: '13px', fontWeight: '400', textAlign: 'left' }}
                    >
                      <span>その他の事項（文例集）</span>
                      {phrasesOpen ? <ChevronUp size={16} color="#64748B" /> : <ChevronDown size={16} color="#64748B" />}
                    </button>
                    {phrasesOpen ? (
                      <div style={{ padding: '0 16px 16px' }}>
                        {renderPhraseGroup('others', 'その他の事項')}
                        {renderPhraseGroup('special', '売買契約特約条項')}

                        <div style={{ fontSize: '12px', color: '#94A3B8', marginBottom: '4px' }}>
                          {'転記される文字数：' + buildPhraseText().length + '文字'}
                        </div>
                        {buildPhraseText().length > PHRASE_LIMIT ? (
                          <div style={{ fontSize: '12px', color: '#FACC15', marginBottom: '8px' }}>
                            Excelの欄に収まらない可能性があります。印刷前に行の高さを広げるか、別紙にしてください
                          </div>
                        ) : null}

                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                          <button
                            onClick={savePhrases}
                            style={{ background: '#c9a84c', color: '#0A0F1E', padding: '8px 20px', borderRadius: '6px', border: 'none', cursor: 'pointer', fontSize: '13px', fontWeight: '500' }}
                          >
                            保存
                          </button>
                          <button
                            onClick={resetPhrases}
                            style={{ background: 'transparent', border: '1px solid #334155', color: phrasesResetConfirm ? '#FACC15' : '#94A3B8', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: '400' }}
                          >
                            {phrasesResetConfirm ? 'もう一度押すと初期文例に戻します' : '初期文例に戻す'}
                          </button>
                        </div>
                        {phrasesResetConfirm ? (
                          <div style={{ fontSize: '12px', color: '#FACC15', marginTop: '8px' }}>
                            追加・編集した文例はすべて消えます。よろしければもう一度「初期文例に戻す」を押してください。
                          </div>
                        ) : null}
                        {phrasesMessage ? (
                          <div style={{ fontSize: '12px', color: phrasesMessage === '保存しました' ? '#4ade80' : phrasesMessage.indexOf('できませんでした') !== -1 ? '#EF4444' : '#94A3B8', marginTop: '8px' }}>{phrasesMessage}</div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* 左：Excelファイルを選択（選んだ後はファイル名を表示）／右：転記してダウンロード。狭い画面では折り返して縦に並ぶ */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'stretch' }}>
                  <div style={{ flex: '1 1 220px', minWidth: 0, display: 'flex', gap: '4px' }}>
                    <button
                      onClick={() => templateInputRef.current ? templateInputRef.current.click() : null}
                      title={templateFile ? templateFile.name + '（押すと選び直せます）' : 'Excelファイルを選択'}
                      style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', background: 'transparent', border: templateFile ? '1px solid #475569' : '1px dashed #475569', color: templateFile ? '#E2E8F0' : '#94A3B8', padding: '10px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '14px', fontWeight: '400' }}
                    >
                      <FileSpreadsheet size={18} style={{ flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{templateFile ? templateFile.name : 'Excelファイルを選択'}</span>
                    </button>
                    {templateFile ? (
                      <button
                        onClick={() => { setTemplateFile(null); setExportResult(null); setExportError('') }}
                        title="選んだExcelファイルを外す"
                        style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#EF4444', background: 'transparent', border: '1px solid #1E293B', borderRadius: '6px', cursor: 'pointer', padding: '0 10px' }}
                      >
                        <X size={16} />
                      </button>
                    ) : null}
                  </div>
                  <button
                    onClick={handleExport}
                    disabled={!templateFile || exportLoading}
                    style={{ flex: '1 1 220px', minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', background: !templateFile || exportLoading ? '#1E293B' : '#c9a84c', color: !templateFile || exportLoading ? '#64748B' : '#0A0F1E', padding: '10px 24px', borderRadius: '6px', border: 'none', cursor: !templateFile || exportLoading ? 'not-allowed' : 'pointer', fontSize: '14px', fontWeight: '500' }}
                  >
                    <Download size={18} style={{ flexShrink: 0 }} />
                    {exportLoading ? '転記中...' : '転記してダウンロード'}
                  </button>
                </div>

                {isBeta ? (
                  <div style={{ fontSize: '13px', fontWeight: '400', color: '#F59E0B', marginTop: '8px', lineHeight: '1.6' }}>下書きと書類は、最後に使った日から30日で自動的に消えます。Excel はダウンロードして保存してください。</div>
                ) : null}

                {exportResult ? (
                  <div style={{ marginTop: '10px' }}>
                    <div style={{ fontSize: '13px', color: '#4ade80' }}>{exportResult.written}項目を転記しました</div>
                    {exportResult.skipped > 0 ? (
                      <div style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
                        {exportResult.skipped}項目は書類から判定できなかったため空欄のままです
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {exportError ? (
                  <div style={{ marginTop: '10px' }}>
                    <div style={{ fontSize: '12px', color: '#EF4444' }}>{exportError}</div>
                    {exportNeedLogin ? (
                      <button
                        onClick={() => { window.location.href = '/login' }}
                        style={{ background: '#c9a84c', color: '#0A0F1E', fontSize: '13px', fontWeight: '500', padding: '6px 16px', borderRadius: '6px', border: 'none', cursor: 'pointer', marginTop: '6px' }}
                      >
                        ログインする
                      </button>
                    ) : null}
                  </div>
                ) : null}

                {exportResult && exportResult.slopeNotApplicable ? (
                  <div style={{ background: '#1c1007', border: '1px solid #92400e', color: '#fbbf24', padding: '8px 12px', borderRadius: '6px', fontSize: '12px', marginTop: '10px' }}>
                    用途地域が2つ以上・指定なし等のため、道路斜線・隣地斜線・北側斜線は自動で判定していません。空欄になっているので、宅建士が確認して記入してください。
                  </div>
                ) : null}

                {exportResult && exportResult.slopeNorthNeedsCheck ? (
                  <div style={{ background: '#1c1007', border: '1px solid #92400e', color: '#fbbf24', padding: '8px 12px', borderRadius: '6px', fontSize: '12px', marginTop: '10px' }}>
                    中高層住居専用地域のため、北側斜線は日影規制の有無によって変わります。空欄になっているので、確認して記入してください。
                  </div>
                ) : null}

                {propertyType === '戸建' ? (
                  <div style={{ fontSize: '11px', color: '#64748B', marginTop: '10px' }}>
                    建物が4階以上ある場合、床面積は転記されません。手入力してください。
                  </div>
                ) : null}

                <div style={{ fontSize: '11px', color: '#475569', marginTop: '10px' }}>
                  転記後のファイルは必ず宅建士が全項目を確認してください。
                </div>
                </div>
                )}
              </div>
              <button
                onClick={() => { window.location.href = '/pro/investigation' }}
                style={{ background: '#D4AF37', color: '#0A0F1E', padding: '12px 24px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontSize: '14px', fontWeight: '500', textAlign: 'left' }}
              >
                AI現地調査室で物件を詳細調査する
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return null
}
