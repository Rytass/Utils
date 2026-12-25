/**
 * 文字欄位只接受字串、數字或省略。REST body 未經 DTO 轉換，物件或陣列會原樣進到 XMLBuilder
 * 變成巢狀元素（`@_` 開頭的鍵會變屬性），平台退件時號碼已經用掉。
 */
export const isScalarText = (value: unknown): boolean =>
  value === undefined || value === null || typeof value === 'string' || typeof value === 'number';
