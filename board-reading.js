// 來源讀取要求送出後，以來源時間與採集器狀態判斷進度。
export function readingProgress(data, request) {
 if (!request) return null;
 const stamp = data?.captured_at;
 const newer = stamp && stamp !== request.previous && Number.isFinite(Date.parse(stamp))
   && Date.parse(stamp) >= request.started - 5000;
 if (newer) return {done:true, text:'來源讀取成功，已顯示最新讀數。'};
 const collector = data?.collector || {};
 const currentStatus = Date.parse(collector.at || '') >= request.started - 1000;
 if (currentStatus && ['failed','stopped','stalled'].includes(collector.status)) {
   return {done:true, failed:true, text:'讀取未完成，'+(collector.message || '請檢查本機連線後重試。')};
 }
 if (collector.status === 'needs_login') return {done:false, text:'等待消防系統登入，請在本機 Chrome 完成登入。'};
 if (['starting','reading','running','retry_wait'].includes(collector.status)) {
   return {done:false, text:collector.message || '正在讀取來源…'};
 }
 return {done:false, text:'讀取要求已送出，等待新的來源讀數與同步結果…'};
}
