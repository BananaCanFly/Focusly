export function formatLocalDate(date = new Date()) {
  // 业务归属日必须跟随用户所在时区。toISOString() 表示 UTC，在东八区凌晨
  // 截取前 10 位可能得到前一天；它只适合 createTime 这类绝对时间戳。
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getToday() {
  return formatLocalDate(new Date())
}

export function shiftLocalDate(dateKey, offset) {
  const [year, month, day] = dateKey.split('-').map(Number)
  // 使用本地中午避免部分时区在夏令时切换的午夜附近产生日期偏移。
  const date = new Date(year, month - 1, day, 12)
  date.setDate(date.getDate() + offset)
  return formatLocalDate(date)
}

export function getRecentLocalDates(days, endDate = getToday()) {
  return Array.from({ length: days }, (_, index) =>
    shiftLocalDate(endDate, index - days + 1),
  )
}

export function formatMonthDay(dateKey) {
  const [, month, day] = dateKey.split('-')
  return `${Number(month)}/${Number(day)}`
}
