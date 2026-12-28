import crypto from 'node:crypto';
import * as iconv from 'iconv-lite';
import { desMac, getSSLAuthIV } from './ctbc-crypto-core';
import {
  CTBC_ERROR_CODES,
  CTBCPosApiConfig,
  CTBCPosApiQueryParams,
  CTBCPosApiRefundParams,
  CTBCPosApiCancelRefundParams,
  CTBCPosApiResponse,
  CTBCPosApiReversalParams,
  CTBCPosApiCapRevParams,
} from './typings';
import { debugPayment } from './ctbc-payment';
import { redactCardData } from './ctbc-redact';
import { assertFullCancellation } from './ctbc-refund-guard';
import { CTBCAlreadyRefundedError, CTBCHtmlErrorResponseError, CTBCRefundNotExecutedError } from './errors';

function checkMerid(input: string): true | number {
  if (!input) {
    return CTBC_ERROR_CODES.ERR_INVALID_MERID;
  }

  if (!isNumeric(input)) {
    return CTBC_ERROR_CODES.ERR_INVALID_MERID;
  }

  return true;
}

function isNumeric(input: string): boolean {
  return /^\d+$/.test(input);
}

function checkLidm(input: string): true | number {
  const MAX_LENGTH = 19;

  if (!input || input.length === 0 || input.length > MAX_LENGTH) {
    return CTBC_ERROR_CODES.ERR_INVALID_LIDM;
  }

  if (!checkValidSymbol(input)) {
    return CTBC_ERROR_CODES.ERR_INVALID_LIDM;
  }

  return true;
}

function checkValidSymbol(input: string): boolean {
  return /^[a-zA-Z0-9_]+$/.test(input);
}

function checkOrgAmt(input: string): true | number {
  if (!isNumeric(input)) {
    return CTBC_ERROR_CODES.ERR_INVALID_ORG_AMT;
  }

  return true;
}

function checkAuthCode(input: string): true | number {
  if (!input || input === null) {
    return true;
  }

  if (input === '' || input.length > 6 || !/^[A-Za-z0-9]+$/.test(input)) {
    return CTBC_ERROR_CODES.ERR_INVALID_AUTH_CODE;
  }

  return true;
}

function checkTxType(input: string): true | number {
  if (!input) {
    return CTBC_ERROR_CODES.ERR_INVALID_TX_TYPE;
  }

  const validTypes = ['Q', 'A', 'S', 'V', 'R'];

  if (!validTypes.includes(input)) {
    return CTBC_ERROR_CODES.ERR_INVALID_TX_TYPE;
  }

  return true;
}

function getJsonString(
  name: string,
  name2: string | null,
  type: string | null,
  value: string,
  quote: string = '"',
): string {
  let jsonStr = '';
  let nameStr = name;

  if (name2) {
    nameStr = `${name}${name2}`;
  }

  jsonStr += `${quote}${nameStr}${quote}:`;

  if (type === 'N') {
    jsonStr += value;
  } else {
    // Escape so a quote or backslash in a value cannot add or override JSON fields
    jsonStr += `${quote}${JSON.stringify(`${value}`).slice(1, -1)}${quote}`;
  }

  return jsonStr;
}

function getMacValue(dataString: string, macKey: string): string {
  if (macKey.length === 8) {
    return getMacValue8(dataString, macKey);
  } else if (macKey.length === 24) {
    return getMacValue24(dataString, macKey);
  }

  throw new Error('Invalid MAC key length');
}

function getMacValueSub(dataString: string, macKey: string): string {
  if (macKey.length === 8) {
    return getMacValue8Sub(dataString, macKey);
  } else if (macKey.length === 24) {
    return getMacValue24Sub(dataString, macKey);
  }

  throw new Error('Invalid MAC key length');
}

function getMacValue8(dataString: string, macKey: string): string {
  const big5Data = iconv.encode(dataString, 'big5');

  return desMac(big5Data, macKey);
}

function getMacValue8Sub(dataString: string, macKey: string): string {
  const big5Data = iconv.encode(dataString, 'big5');
  const mac = desMac(big5Data, macKey);

  return mac.slice(-16);
}

function getMacValue24(dataString: string, macKey: string): string {
  const big5Data = iconv.encode(dataString, 'big5');
  const mac = desMac(big5Data, macKey);

  return mac;
}

function getMacValue24Sub(dataString: string, macKey: string): string {
  const big5Data = iconv.encode(dataString, 'big5');
  const mac = desMac(big5Data, macKey);

  return mac.slice(-48); // 取最後 48 字元
}

// 解密 MAC 值 - 對應 PHP 的 decodeDESMAC
function decodeMacValue(macValue: string, macKey: string): string {
  const decipher = crypto.createDecipheriv('des-ede3-cbc', Buffer.from(macKey, 'utf8'), getSSLAuthIV());

  decipher.setAutoPadding(false);

  const decrypted = Buffer.concat([decipher.update(Buffer.from(macValue, 'hex')), decipher.final()]);

  // 使用與 PHP 相同的 PKCS#5 unpadding
  const decryptedBuffer = pkcs5Unpad(decrypted);

  // 如果包含 '}' 字符，則進行字符編碼轉換（PHP 中會從 BIG-5 轉 UTF-8）
  // 使用 iconv-lite 來處理 Big5 編碼轉 UTF-8
  try {
    // 先嘗試用 Big5 解碼
    const decryptedStr = iconv.decode(decryptedBuffer, 'big5');

    return decryptedStr;
  } catch (error) {
    // 如果 Big5 解碼失敗，回退到 UTF-8
    console.warn('Big5 解碼失敗，使用 UTF-8 解碼:', error);

    return decryptedBuffer.toString('utf8');
  }
}

// PKCS#5 Unpadding - 對應 PHP 的 pkcs5Unpad
function pkcs5Unpad(data: Buffer): Buffer {
  const pad = data[data.length - 1];

  if (pad > data.length) {
    throw new Error('Invalid padding');
  }

  // 驗證 padding 的完整性
  for (let i = data.length - pad; i < data.length; i++) {
    if (data[i] !== pad) {
      throw new Error('Invalid padding');
    }
  }

  const result = data.slice(0, data.length - pad);

  return result;
}

// 合法回應為 key1=value1&key2=value2&<hex>，第 4 段必為 3DES 密文，
// 因此長度必為 8-byte 區塊的倍數（16 個十六進位字元）。單純檢查「是否為 hex」不夠：
// HTML 頁面裡一個 <a href="?a=1&b=2"> 就會讓第 4 段變成 'b'，剛好通過而繞開偵測。
// 先確認是合法封包再判 HTML，避免 CTBC 對正常回應誤標 text/html 時整條金流被擋下。
function looksLikeCtbcEnvelope(responseText: string): boolean {
  const parts = responseText.trim().split(/[&=]/);

  if (parts.length < 4) {
    return false;
  }

  const ciphertext = parts[3];

  return ciphertext.length >= 16 && ciphertext.length % 16 === 0 && /^[0-9a-f]+$/i.test(ciphertext);
}

// 維護公告頁前面可能夾 BOM、XML 宣告或 proxy/WAF 注入的註解，需逐層剝除後再比對
function stripLeadingNoise(responseText: string): string {
  let rest = responseText.replace(/^[\s\uFEFF]+/, '');

  for (;;) {
    const next = rest.replace(/^<\?xml[^>]*\?>\s*/i, '').replace(/^<!--[\s\S]*?-->\s*/, '');

    if (next === rest) {
      return rest;
    }

    rest = next;
  }
}

// CTBC 系統維護時會回傳 HTML 公告頁，可能帶 <!DOCTYPE>，也可能搭配 5xx 狀態碼
function isHtmlErrorResponse(contentType: string | null, responseText: string): boolean {
  if (looksLikeCtbcEnvelope(responseText)) {
    return false;
  }

  if (contentType && /^\s*(?:text\/html|application\/xhtml\+xml)\s*(?:;|$)/i.test(contentType)) {
    return true;
  }

  return /^(?:<!doctype\s+html|<html|<head|<body)/i.test(stripLeadingNoise(responseText));
}

function parseResponse(responseStr: string, macKey: string): CTBCPosApiResponse | number {
  // 解析格式：key1=value1&key2=value2&encryptedData
  const parts = responseStr.split(/[&=]/);

  if (parts.length < 4) {
    return CTBC_ERROR_CODES.ERR_RESPONSE_PARSE_FAILED;
  }

  const encryptedData = parts[3];
  const decodedData = decodeMacValue(encryptedData, macKey);

  // 尋找 JSON 結尾
  const jsonEndIndex = decodedData.lastIndexOf('}');

  if (jsonEndIndex === -1) {
    return CTBC_ERROR_CODES.ERR_JSON_DECODE_FAILED;
  }

  const jsonStr = decodedData.slice(0, jsonEndIndex + 1);

  try {
    const jsonDecoded = JSON.parse(jsonStr);

    return jsonDecoded;
  } catch (_error) {
    return CTBC_ERROR_CODES.ERR_RESPONSE_PARSE_FAILED;
  }
}

// 網路請求發送與回應處理
// @throws {CTBCHtmlErrorResponseError} CTBC 回傳 HTML 錯誤／維護公告頁時拋出；其餘錯誤一律以錯誤碼回傳
async function sendAndGetResponse(
  config: CTBCPosApiConfig,
  merid: string,
  requestData: string,
): Promise<CTBCPosApiResponse | number> {
  const controller = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    const macSubString = getMacValueSub(requestData, config.MacKey);
    const apiEncString = getMacValue(requestData + macSubString, config.MacKey);

    const formData = new URLSearchParams({
      ApiEnc: apiEncString,
      MERID: merid,
    });

    timeoutId = setTimeout(() => controller.abort(), 30000);

    debugPayment('CTBC API 請求 URL:', config.URL);
    debugPayment('CTBC API 請求資料:', requestData);

    // 配置標準的 HTTPS 請求選項
    const fetchOptions: RequestInit = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: formData.toString(),
      signal: controller.signal,
    };

    const response = await fetch(config.URL, fetchOptions);

    // 逾時必須涵蓋 body 讀取：維護頁可能只回 header 就把 body 掛住
    const responseText = await response.text();

    debugPayment('CTBC API 回應狀態:', response.status);

    // 維護公告頁常伴隨 5xx 狀態碼，需先於 response.ok 判斷，否則會被誤判為連線失敗
    if (isHtmlErrorResponse(response.headers?.get('content-type') ?? null, responseText)) {
      throw new CTBCHtmlErrorResponseError(responseText);
    }

    if (!response.ok) {
      return CTBC_ERROR_CODES.ERR_HOST_CONNECTION_FAILED;
    }

    const parsedResponse = parseResponse(responseText, config.MacKey);

    debugPayment('CTBC API 回應內容:', redactCardData(parsedResponse));

    return parsedResponse;
  } catch (error) {
    if (error instanceof CTBCHtmlErrorResponseError) {
      throw error;
    }

    debugPayment('CTBC API request failed:', error);

    return CTBC_ERROR_CODES.ERR_HOST_CONNECTION_FAILED;
  } finally {
    clearTimeout(timeoutId);
  }
}

// POS API 查詢功能
// @throws {CTBCHtmlErrorResponseError} CTBC 回傳 HTML 錯誤／維護公告頁時拋出；其餘錯誤以錯誤碼回傳
export async function posApiQuery(
  config: CTBCPosApiConfig,
  params: CTBCPosApiQueryParams,
): Promise<CTBCPosApiResponse | number> {
  // 參數驗證
  const meridCheck = checkMerid(params.MERID);

  if (meridCheck !== true) {
    return meridCheck;
  }

  const lidmCheck = checkLidm(params['LID-M']);

  if (lidmCheck !== true) {
    return lidmCheck;
  }

  if (params.TxType) {
    const txTypeCheck = checkTxType(params.TxType);

    if (txTypeCheck !== true) {
      return txTypeCheck;
    }
  }

  // 建構請求 URL
  const requestConfig = { ...config };

  requestConfig.URL += '/NewQuery/InquiryByLidm';

  // 建構 JSON 請求資料
  let requestData = '{';

  requestData += getJsonString('MERID', null, 'S', params.MERID, '"');
  requestData += ',';
  requestData += getJsonString('LID-M', null, 'S', params['LID-M'], '"');
  requestData += ',';
  requestData += getJsonString('VERSION', null, 'S', '3.2', '"');
  requestData += ',';
  requestData += getJsonString('SwRevision', null, 'S', 'MicroQuery Server 3.2 (2019/10/25)', '"');

  if (params.TxType) {
    requestData += ',';
    requestData += getJsonString('TxType', null, 'S', params.TxType, '"');
  }

  if (params.TxID) {
    requestData += ',';
    requestData += getJsonString('TxID', null, 'S', params.TxID, '"');
  }

  if (params.Tx_ATTRIBUTE) {
    requestData += ',';
    requestData += getJsonString('Tx_ATTRIBUTE', null, 'S', params.Tx_ATTRIBUTE, '"');
  }

  requestData += '}';

  debugPayment('posApiQuery Request Data:', requestData);

  return sendAndGetResponse(requestConfig, params.MERID, requestData);
}

// POS API 退款功能
// @throws {CTBCHtmlErrorResponseError} CTBC 回傳 HTML 錯誤／維護公告頁時拋出；其餘錯誤以錯誤碼回傳
export async function posApiRefund(
  config: CTBCPosApiConfig,
  params: CTBCPosApiRefundParams,
): Promise<CTBCPosApiResponse | number> {
  // 參數驗證
  const meridCheck = checkMerid(params.MERID);

  if (meridCheck !== true) {
    return meridCheck;
  }

  const lidmCheck = checkLidm(params['LID-M']);

  if (lidmCheck !== true) {
    return lidmCheck;
  }

  const orgAmtCheck = checkOrgAmt(params.OrgAmt);

  if (orgAmtCheck !== true) {
    return orgAmtCheck;
  }

  if (params.AuthCode) {
    const authCodeCheck = checkAuthCode(params.AuthCode);

    if (authCodeCheck !== true) {
      return authCodeCheck;
    }
  }

  // 建構請求 URL
  const requestConfig = { ...config };

  requestConfig.URL += '/NewPos/Refund';

  // 建構部分退款金額字串
  let refundAmtString = '';

  if (params.currency && params.PurchAmt && params.exponent) {
    refundAmtString = `${params.currency} ${params.PurchAmt} ${params.exponent}`;
  }

  let originalAmtString = '';

  if (params.currency && params.OrgAmt && params.exponent) {
    originalAmtString = `${params.currency} ${params.OrgAmt} ${params.exponent}`;
  }

  // 建構 JSON 請求資料
  let requestData = '{';

  requestData += getJsonString('MERID', null, 'S', params.MERID, '"');
  requestData += ',';
  requestData += getJsonString('LID-M', null, 'S', params['LID-M'], '"');

  if (params.AuthCode) {
    requestData += ',';
    requestData += getJsonString('AuthCode', null, 'S', params.AuthCode, '"');
  }

  if (refundAmtString) {
    requestData += ',';
    requestData += getJsonString('CredAmt', null, null, refundAmtString, '"');
  }

  if (originalAmtString) {
    requestData += ',';
    requestData += getJsonString('OrgAmt', null, null, originalAmtString, '"');
  }

  requestData += ',';
  requestData += getJsonString('XID', null, 'S', params.XID, '"');
  requestData += ',';
  requestData += getJsonString('VERSION', null, 'S', '3.2', '"');
  requestData += ',';
  requestData += getJsonString('SwRevision', null, 'S', 'MicroRefund Server 3.2 (2019/10/25)', '"');

  requestData += '}';

  debugPayment('posApiRefund Request Data:', requestData);

  return sendAndGetResponse(requestConfig, params.MERID, requestData);
}

// POS API 退款撤銷功能
// @throws {CTBCHtmlErrorResponseError} CTBC 回傳 HTML 錯誤／維護公告頁時拋出；其餘錯誤以錯誤碼回傳
export async function posApiCancelRefund(
  config: CTBCPosApiConfig,
  params: CTBCPosApiCancelRefundParams,
): Promise<CTBCPosApiResponse | number> {
  // 參數驗證
  const meridCheck = checkMerid(params.MERID);

  if (meridCheck !== true) {
    return meridCheck;
  }

  const lidmCheck = checkLidm(params['LID-M']);

  if (lidmCheck !== true) {
    return lidmCheck;
  }

  const orgAmtCheck = checkOrgAmt(params.CredRevAmt);

  if (orgAmtCheck !== true) {
    return orgAmtCheck;
  }

  if (params.AuthCode) {
    const authCodeCheck = checkAuthCode(params.AuthCode);

    if (authCodeCheck !== true) {
      return authCodeCheck;
    }
  }

  // 建構請求 URL
  const requestConfig = { ...config };

  requestConfig.URL += '/NewPos/RefundRev';

  // 建構部分退款金額字串
  let cancelRefundAmtString = '';

  if (params.currency && params.CredRevAmt && params.exponent) {
    cancelRefundAmtString = `${params.currency} 0 ${params.exponent}`;
  }

  let originalRefundAmtString = '';

  if (params.currency && params.CredRevAmt && params.exponent) {
    originalRefundAmtString = `${params.currency} ${params.CredRevAmt} ${params.exponent}`;
  }

  // 建構 JSON 請求資料
  let requestData = '{';

  requestData += getJsonString('MERID', null, 'S', params.MERID, '"');
  requestData += ',';
  requestData += getJsonString('LID-M', null, 'S', params['LID-M'], '"');
  requestData += ',';
  requestData += getJsonString('XID', null, 'S', params.XID, '"');

  if (params.AuthCode) {
    requestData += ',';
    requestData += getJsonString('AuthCode', null, 'S', params.AuthCode, '"');
  }

  if (cancelRefundAmtString) {
    requestData += ',';
    requestData += getJsonString('CredRevAmt', null, null, cancelRefundAmtString, '"');
  }

  if (originalRefundAmtString) {
    requestData += ',';
    requestData += getJsonString('OrgAmt', null, null, originalRefundAmtString, '"');
  }

  requestData += ',';
  requestData += getJsonString('VERSION', null, 'S', '3.2', '"');
  requestData += ',';
  requestData += getJsonString('SwRevision', null, 'S', 'MicroRefund Server 3.2 (2019/10/25)', '"');

  requestData += '}';

  debugPayment('posApiCancelRefund Request Data:', requestData);

  return sendAndGetResponse(requestConfig, params.MERID, requestData);
}

// POS API 授權取消 (Reversal)
// @throws {CTBCHtmlErrorResponseError} CTBC 回傳 HTML 錯誤／維護公告頁時拋出；其餘錯誤以錯誤碼回傳
export async function posApiReversal(
  config: CTBCPosApiConfig,
  params: CTBCPosApiReversalParams,
): Promise<CTBCPosApiResponse | number> {
  const meridCheck = checkMerid(params.MERID);

  if (meridCheck !== true) return meridCheck;
  const lidmCheck = checkLidm(params['LID-M']);

  if (lidmCheck !== true) return lidmCheck;

  const requestConfig = { ...config };

  requestConfig.URL += '/NewPos/Reversal';

  let reversalAmtString = '';

  if (params.currency && params.OrgAmt && params.exponent) {
    reversalAmtString = `${params.currency} 0 ${params.exponent}`;
  }

  let originalAmtString = '';

  if (params.currency && params.OrgAmt && params.exponent) {
    originalAmtString = `${params.currency} ${params.OrgAmt} ${params.exponent}`;
  }

  let requestData = '{';

  requestData += getJsonString('MERID', null, 'S', params.MERID, '"');
  requestData += ',' + getJsonString('LID-M', null, 'S', params['LID-M'], '"');
  requestData += ',' + getJsonString('XID', null, 'S', params.XID, '"');
  requestData += ',' + getJsonString('AuthCode', null, 'S', params.AuthCode, '"');
  requestData += ',' + getJsonString('OrgAmt', null, 'S', originalAmtString, '"');
  requestData += ',' + getJsonString('AuthNewAmt', null, 'S', reversalAmtString, '"');
  requestData += ',' + getJsonString('VERSION', null, 'S', '3.2', '"');
  requestData += ',' + getJsonString('SwRevision', null, 'S', 'MicroReversal Server 3.2 (2019/10/25)', '"');
  requestData += '}';

  debugPayment('posApiReversal Request Data:', requestData);

  return sendAndGetResponse(requestConfig, params.MERID, requestData);
}

// POS API 請款取消 (CapRev)
// @throws {CTBCHtmlErrorResponseError} CTBC 回傳 HTML 錯誤／維護公告頁時拋出；其餘錯誤以錯誤碼回傳
export async function posApiCapRev(
  config: CTBCPosApiConfig,
  params: CTBCPosApiCapRevParams,
): Promise<CTBCPosApiResponse | number> {
  const meridCheck = checkMerid(params.MERID);

  if (meridCheck !== true) return meridCheck;
  const lidmCheck = checkLidm(params['LID-M']);

  if (lidmCheck !== true) return lidmCheck;

  const requestConfig = { ...config };

  requestConfig.URL += '/NewPos/CapRev';

  let capRevAmtString = '';

  if (params.currency && params.OrgAmt && params.exponent) {
    capRevAmtString = `${params.currency} 0 ${params.exponent}`;
  }

  let originalAmtString = '';

  if (params.currency && params.OrgAmt && params.exponent) {
    originalAmtString = `${params.currency} ${params.OrgAmt} ${params.exponent}`;
  }

  let requestData = '{';

  requestData += getJsonString('MERID', null, 'S', params.MERID, '"');
  requestData += ',' + getJsonString('LID-M', null, 'S', params['LID-M'], '"');
  requestData += ',' + getJsonString('XID', null, 'S', params.XID, '"');
  requestData += ',' + getJsonString('AuthCode', null, 'S', params.AuthCode, '"');
  requestData += ',' + getJsonString('OrgAmt', null, 'S', originalAmtString, '"');
  requestData += ',' + getJsonString('CapRevAmt', null, 'S', capRevAmtString, '"');
  requestData += ',' + getJsonString('VERSION', null, 'S', '3.2', '"');
  requestData += ',' + getJsonString('SwRevision', null, 'S', 'MicroCapRev Server 3.2 (2019/10/25)', '"');
  requestData += '}';

  debugPayment('posApiCapRev Request Data:', requestData);

  return sendAndGetResponse(requestConfig, params.MERID, requestData);
}

// 根據查詢結果判斷下一步（Reversal / CapRev / Refund）
export function getPosNextActionFromInquiry(inquiry: CTBCPosApiResponse): PosAction {
  // 以 CurrentState 作為主要判斷依據
  // -1: 授權失敗 → Failed
  // 0: 訂單已取消 → None
  // 1: 授權成功 → Reversal
  // 10: 已請款(處理中) → CapRev
  // 11: 已請款處理中 → Pending
  // 12: 已請款成功 → Refund
  // 13: 已請款失敗 → Failed
  // 20: 已退款(退款結帳中) → Forbidden
  // 21: 已退款(退款中) → Pending
  // 22: 已退款成功 → Forbidden
  // 23: 已退款失敗 → Failed

  const raw = inquiry.CurrentState;
  const nextStepAvailableStates = [1, 10, 12, 20, 22];
  const pendingStates = [11, 21];
  const failedStates = [-1, 13, 23];
  const finishedStates = [0];

  if (typeof raw === 'string' && raw.trim().length > 0) {
    const state = Number(raw);

    if (!Number.isNaN(state)) {
      if (nextStepAvailableStates.includes(state)) {
        // 可進行下一步的狀態
        if (state === 1) return 'Reversal';

        if (state === 10) return 'CapRev';

        if (state === 12) return 'Refund';

        if (state === 20) return 'Forbidden'; // 退款中，不允許重複退款，可取消退款

        if (state === 22) return 'Forbidden'; // 已退款成功，不允許重複退款
      }

      if (pendingStates.includes(state)) return 'Pending';

      if (failedStates.includes(state)) return 'Failed';

      if (finishedStates.includes(state)) return 'None';

      return 'None';
    }
  }

  return 'None';
}

export type PosAction = 'Reversal' | 'CapRev' | 'Refund' | 'None' | 'Pending' | 'Failed' | 'Forbidden';

// 退款前的查詢失敗時尚未送出任何退款請求，一律以 CTBCRefundNotExecutedError 表示
export async function inquireBeforeRefund(
  config: CTBCPosApiConfig,
  params: Pick<CTBCPosApiRefundParams, 'MERID' | 'LID-M'>,
): Promise<CTBCPosApiResponse> {
  const inquiry = await posApiQuery(config, {
    MERID: params.MERID,
    'LID-M': params['LID-M'],
    Tx_ATTRIBUTE: 'TX_AUTH',
  }).catch((error: unknown) => {
    throw new CTBCRefundNotExecutedError('Transaction inquiry failed, no refund was requested.', { cause: error });
  });

  if (typeof inquiry === 'number') {
    throw new CTBCRefundNotExecutedError(
      `Transaction inquiry failed with error code: ${inquiry}, no refund was requested.`,
    );
  }

  if (inquiry.RespCode !== '0') {
    throw new CTBCRefundNotExecutedError(
      `Transaction inquiry failed (RespCode: ${inquiry.RespCode}, ErrCode: ${inquiry.ErrCode}), no refund was requested.`,
    );
  }

  return inquiry;
}

// 智慧取消/退款（POS 版）：查詢 → 決策 → 執行
// @throws {CTBCAlreadyRefundedError} 銀行端已有退款紀錄時拋出（未送出任何退款請求）
// @throws {CTBCRefundNotExecutedError} 查詢失敗、請款完成前的部分退款，或無法判斷交易狀態時拋出（未送出任何退款請求）
// @throws {CTBCHtmlErrorResponseError} 送出取消／退款後 CTBC 回傳 HTML 錯誤／維護公告頁時拋出；其餘錯誤以錯誤碼回傳
export async function posApiSmartCancelOrRefund(
  config: CTBCPosApiConfig,
  params: CTBCPosApiRefundParams,
): Promise<{
  action: PosAction;
  response: CTBCPosApiResponse | number;
  inquiry: CTBCPosApiResponse;
}> {
  const inq = await inquireBeforeRefund(config, params);
  const action = getPosNextActionFromInquiry(inq);

  debugPayment(`Determined pos action: ${action}, parameters:`, params);

  // 20 退款結帳中、21 退款中、22 退款成功，與 CTBCPayment.query() 視為 REFUNDED 的狀態一致
  if (['20', '21', '22'].includes(inq.CurrentState?.trim())) {
    throw new CTBCAlreadyRefundedError();
  }

  let response: CTBCPosApiResponse | number;

  if (action === 'Reversal' || action === 'CapRev') {
    assertFullCancellation(Number(params.PurchAmt), Number(params.OrgAmt));
  }

  if (action === 'Reversal') {
    response = await posApiReversal(config, {
      MERID: params.MERID,
      'LID-M': params['LID-M'],
      XID: params.XID,
      AuthCode: params.AuthCode,
      OrgAmt: params.OrgAmt,
      AuthNewAmt: params.PurchAmt,
      currency: params.currency,
      exponent: params.exponent,
    });

    debugPayment('posApiSmartCancelOrRefund Reversal response:', redactCardData(response));
  } else if (action === 'CapRev') {
    response = await posApiCapRev(config, {
      MERID: params.MERID,
      'LID-M': params['LID-M'],
      XID: params.XID,
      AuthCode: params.AuthCode,
      OrgAmt: params.OrgAmt,
      CapRevAmt: params.PurchAmt,
      currency: params.currency,
      exponent: params.exponent,
    });

    debugPayment('posApiSmartCancelOrRefund CapRev response:', redactCardData(response));

    response = await posApiReversal(config, {
      MERID: params.MERID,
      'LID-M': params['LID-M'],
      XID: params.XID,
      AuthCode: params.AuthCode,
      OrgAmt: params.OrgAmt,
      AuthNewAmt: params.PurchAmt,
      currency: params.currency,
      exponent: params.exponent,
    });

    debugPayment('posApiSmartCancelOrRefund Reversal after CapRev response:', redactCardData(response));
  } else if (action === 'Refund') {
    // 參數不合規時 posApiRefund 不會送出請求，需與銀行端的失敗區分
    if (checkOrgAmt(params.OrgAmt) !== true || checkAuthCode(params.AuthCode) !== true) {
      throw new CTBCRefundNotExecutedError('Invalid OrgAmt or AuthCode, no refund was requested.');
    }

    response = await posApiRefund(config, params);

    debugPayment('posApiSmartCancelOrRefund Refund response:', redactCardData(response));
  } else if (action === 'Pending') {
    throw new CTBCRefundNotExecutedError('Transaction is still pending, cannot proceed with cancellation or refund.');
  } else if (action === 'Forbidden') {
    throw new CTBCRefundNotExecutedError('Transaction is in a forbidden state for cancellation or refund.');
  } else if (action === 'Failed') {
    throw new CTBCRefundNotExecutedError('Transaction has failed, cannot proceed with cancellation or refund.');
  } else {
    // 只有 CurrentState 0（訂單已取消）能證明款項已取消
    if (Number(inq.CurrentState?.trim() || NaN) !== 0) {
      throw new CTBCRefundNotExecutedError(
        `Cannot determine the transaction state (CurrentState: ${inq.CurrentState}), no refund was requested.`,
      );
    }

    response = inq; // 無需處理，回傳查詢結果
  }

  return { action, response, inquiry: inq };
}
