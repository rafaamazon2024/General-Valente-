// @vitest-environment node
import {describe,it,expect} from 'vitest';
import {parseSummary,summaryFingerprint,summaryStats,trustedBridgeMessage,STUDY_ORIGIN} from '../src/integration/studyBridgeProtocol';
const day={day:1,startPage:11,endPage:20,read:true,blocks:{reading:'completed',communication:'pending',review:'pending'},completedOn:{reading:'2026-12-25'},cardsReviewed:2,recallAnswered:0,reviews:[{due:'2026-12-25',done:false}]};
const data={version:1,cycleId:'cycle-2026-12-25T12:00:00.000Z-2',cycleNumber:2,book:'Padrões de Alta Performance',currentDay:1,days:[day]};
describe('study bridge contract',()=>{
 it('creates summary-only indicators and no invented completion',()=>{
  const s=parseSummary({...data,private:'NO',days:[{...day,answers:'NO'}]});
  expect(JSON.stringify(s)).not.toContain('NO');
  expect(summaryStats(s,'2026-12-25')).toEqual({prepared:1,completed:0,pages:10,cards:2,due:1,todayBlocks:['reading']});
  expect(summaryStats(s,'2026-12-26').todayBlocks).toEqual([]);
 });
 it('deduplicates identical imports and separates different cycles',async()=>{
  const s=parseSummary(data);
  expect(await summaryFingerprint(s)).toEqual(await summaryFingerprint(parseSummary({...data,private:'NO'})));
  expect(await summaryFingerprint(s)).not.toEqual(await summaryFingerprint(parseSummary({...data,cycleId:'cycle-other',cycleNumber:3})));
 });
 it('rejects malformed or duplicate days and wrong bridge session',()=>{
  expect(()=>parseSummary({...data,days:[day,day]})).toThrow();
  expect(()=>parseSummary({...data,days:[{...day,completedOn:{reading:'2026-02-31'}}]})).toThrow();
  const source={},e={origin:STUDY_ORIGIN,source,data:{session:'nonce'}};
  expect(trustedBridgeMessage(e,STUDY_ORIGIN,source,'nonce')).toBe(true);
  expect(trustedBridgeMessage(e,'https://wrong.invalid',source,'nonce')).toBe(false);
  expect(trustedBridgeMessage(e,STUDY_ORIGIN,{},'nonce')).toBe(false);
  expect(trustedBridgeMessage(e,STUDY_ORIGIN,source,'other')).toBe(false);
 });
});
