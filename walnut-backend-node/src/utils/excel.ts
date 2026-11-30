import type { FastifyReply } from 'fastify'

/** 简化的 Excel 导出工具（生成 CSV 格式）。 */
export class ExcelUtil {
  /** 导出 CSV 文件。 */
  static async exportCsv(
    reply: FastifyReply,
    data: any[],
    headers: Record<string, string>,
    filename: string,
  ): Promise<void> {
    const headerKeys = Object.keys(headers)
    const headerLabels = Object.values(headers)

    // 生成 CSV 内容
    const lines: string[] = []

    // 添加 BOM 以支持 Excel 打开中文
    lines.push('\ufeff' + headerLabels.join(','))

    // 添加数据行
    for (const row of data) {
      const values = headerKeys.map((key) => {
        const value = row[key]
        if (value === null || value === undefined) return ''
        const str = String(value)
        // 如果包含逗号、换行或引号，用引号包裹
        if (str.includes(',') || str.includes('\n') || str.includes('"')) {
          return `"${str.replace(/"/g, '""')}"`
        }
        return str
      })
      lines.push(values.join(','))
    }

    const csvContent = lines.join('\n')
    const buffer = Buffer.from(csvContent, 'utf-8')

    reply.header('Content-Type', 'text/csv; charset=utf-8')
    reply.header('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}.csv"`)
    reply.header('Content-Length', String(buffer.length))
    reply.send(buffer)
  }

  /** 导出 Excel 文件（简化版，实际返回 CSV）。 */
  static async exportExcel(
    reply: FastifyReply,
    data: any[],
    headers: Record<string, string>,
    filename: string,
  ): Promise<void> {
    // 简化实现：直接导出 CSV，但使用 .xlsx 扩展名
    // 实际项目中应使用 exceljs 或 xlsx 库生成真正的 Excel 文件
    await this.exportCsv(reply, data, headers, filename)
  }
}
