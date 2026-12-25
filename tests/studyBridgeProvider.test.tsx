import React from 'react';
import {describe,it,expect,vi,beforeEach} from 'vitest';
import {act,renderHook} from '@testing-library/react';
import {webcrypto} from 'node:crypto';
const mocks=vi.hoisted(()=>({setDoc:vi.fn(async()=>{}),auth:{currentUser:{uid:'user-test'} as {uid:string}|null},entries:[] as any[]}));
vi.mock('../src/components/AuthContext',()=>({useAuth:()=>({user:{uid:'user-test'}})}));
vi.mock('../src/firebase',()=>({auth:mocks.auth,db:{},doc:(_db:unknown,path:string,id:string)=>({path,id}),setDoc:mocks.setDoc}));
vi.mock('../src/valente/workspace',()=>({useWorkspace:()=>({entries:mocks.entries,loading:false,error:''})}));
import {StudyBridgeProvider,useStudyBridge} from '../src/integration/StudyBridgeProvider';
const data={version:1,cycleId:'cycle-test-2',cycleNumber:2,currentDay:1,book:'Livro',days:[{day:1,startPage:11,endPage:20,read:false,blocks:{reading:'pending',communication:'pending',review:'pending'},completedOn:{},cardsReviewed:0,recallAnswered:0,reviews:[]}]};
describe('authenticated sync persistence',()=>{
 beforeEach(()=>{mocks.setDoc.mockClear();mocks.auth.currentUser={uid:'user-test'};mocks.entries=[];Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true})});
 it('same snapshot is stored only once under authenticated user, never overwrites legacy record',async()=>{
  const {result}=renderHook(()=>useStudyBridge(),{wrapper:StudyBridgeProvider});
  await act(async()=>{await result.current!.importSummary(data);});
  await act(async()=>{await result.current!.importSummary(data);});
  expect(mocks.setDoc).toHaveBeenCalledTimes(1);
  const [ref,value]=mocks.setDoc.mock.calls[0] as any;
  expect(ref.path).toBe('records');expect(ref.id).toMatch(/^ap-sync-user-test-[a-f0-9]{64}$/);
  expect(value.uid).toBe('user-test');expect(value.type).toBe('gv_ap_sync');
  expect(value.data.summary).toEqual(data);
  await act(async()=>{await result.current!.importSummary({...data,cycleId:'cycle-test-3',cycleNumber:3});});
  expect(mocks.setDoc).toHaveBeenCalledTimes(2);expect((mocks.setDoc.mock.calls[1] as any)[0].id).not.toEqual(ref.id);
 });
 it('refuses to write if signed-in account changed',async()=>{
  const {result}=renderHook(()=>useStudyBridge(),{wrapper:StudyBridgeProvider});mocks.auth.currentUser={uid:'other-user'};
  await expect(result.current!.importSummary(data)).rejects.toThrow();expect(mocks.setDoc).not.toHaveBeenCalled();
 });
});
