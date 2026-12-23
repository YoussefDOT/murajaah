const AR = '٠١٢٣٤٥٦٧٨٩'
export const num = (n: number | string) => String(n).replace(/\d/g, (d) => AR[+d]).replace('.', '٫')

type Forms = [one: string, two: string, few: string, many: string]
/** Arabic counting: مرة واحدة، مرتان، ٣ مرات، ١١ مرة. */
export const count = (n: number, [one, two, few, many]: Forms) => {
  const r = n % 100
  if (n === 1) return one
  if (n === 2) return two
  return `${num(n)} ${r >= 3 && r <= 10 ? few : many}`
}
export const times = (n: number) => count(n, ['مرة واحدة', 'مرتين', 'مرات', 'مرة'])
export const ayahs = (n: number) => count(n, ['آية واحدة', 'آيتان', 'آيات', 'آية'])
export const minutes = (n: number) => count(n, ['دقيقة', 'دقيقتان', 'دقائق', 'دقيقة'])
export const hours = (n: number) => count(n, ['ساعة', 'ساعتان', 'ساعات', 'ساعة'])
export const seconds = (n: number) => count(n, ['ثانية', 'ثانيتان', 'ثوانٍ', 'ثانية'])
export const duration = (ms: number) => {
  if (!isFinite(ms)) return 'حتى توقفها'
  const m = Math.round(ms / 60000)
  if (m < 1) return 'أقل من دقيقة'
  if (m < 60) return minutes(m)
  const h = Math.floor(m / 60)
  return m % 60 ? `${hours(h)} و${minutes(m % 60)}` : hours(h)
}
export const megabytes = (bytes: number) => (bytes < 1e6 ? `${num(Math.max(1, Math.round(bytes / 1e3)))} ك.ب` : `${num(bytes < 1e7 ? (bytes / 1e6).toFixed(1) : Math.round(bytes / 1e6))} م.ب`)
