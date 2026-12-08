export const BOARD_KIND='mc_duty_board_v1';
export const BOARD_KEY='f604e848c93226a82c2abf7cac60b7b5d7bfdc153ce711c9372a96314b9bcf52';
const TAIPEI_TIME_ZONE='Asia/Taipei';
const DATA_STALE_MINUTES=10;
const CARRYOVER_MAX_AGE_MS=26*60*60000;
const CARRYOVER_CUTOFF_HOUR=10;
const DATE_PATTERN=['year','month','day'];

const taipeiParts=now=>{
 const parts=new Intl.DateTimeFormat('en-CA',{
  timeZone:TAIPEI_TIME_ZONE,
  year:'numeric',
  month:'2-digit',
  day:'2-digit',
  hour:'2-digit',
  hourCycle:'h23'
 }).formatToParts(now);
 const get=type=>parts.find(part=>part.type===type)?.value;
 return {day:DATE_PATTERN.map(get).join('-'),hour:Number(get('hour'))};
};
const previousDay=day=>{const date=new Date(day+'T00:00:00+08:00');date.setUTCDate(date.getUTCDate()-1);return taipeiParts(date).day;};
export function boardView(payload,now=new Date()){
 if(payload?.kind!==BOARD_KIND||!payload.duty)throw Error('看板資料格式不正確');
 const duty=structuredClone(payload.duty),icare=structuredClone(payload.icare||{ok:false});
 const taipei=taipeiParts(now),today=taipei.day,age=(now-new Date(duty.captured_at||''))/60000;
 duty.data_age_minutes=Number.isFinite(age)?Math.max(0,Math.floor(age)):null;
 duty.aged=age>DATA_STALE_MINUTES;
 const carryover=duty.date===previousDay(today)&&taipei.hour<CARRYOVER_CUTOFF_HOUR&&Number.isFinite(age)&&age>=-1&&age<=CARRYOVER_MAX_AGE_MS/60000;
 if(duty.date!==today||!Number.isFinite(age)||age< -1){duty.status=carryover?'carryover':'stale';duty.carryover=carryover;if(!carryover)duty.roster_valid=false;}
 if(icare.date!==today){icare.ok=false;icare.error='iCare 尚未取得今日讀數，請等待本機更新。';}
 return {duty,icare};
}
