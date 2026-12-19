import { demoProfile,initialState,people } from '../state/mock';
import type { Profile,State } from '../state/types';
export interface StateRepository {
  load(id:string):State|null;
  save(id:string,state:State):void;
  session():string;
  select(id:string):void;
  reset(id:string):void;
}
const prefix='mindloop.v1.';
function read<T>(key:string,fallback:T):T {
  try {const value=localStorage.getItem(prefix+key);return value?JSON.parse(value) as T:fallback} catch {return fallback}
}
function write(key:string,value:unknown) {
  try {localStorage.setItem(prefix+key,JSON.stringify(value))} catch {window.dispatchEvent(new Event('mindloop-storage-error'))}
}
export const repository:StateRepository={
  load:id=>{
    const state=read<State|null>('state.'+id,null);
    if(!state||state.preferences.themeVersion)return state;
    const theme=state.preferences.theme==='system'?'dark':state.preferences.theme;
    return {...state,preferences:{...state.preferences,theme,themeVersion:1}};
  },
  save:(id,s)=>write('state.'+id,s),
  session:()=>read('session','demo'),
  select:id=>write('session',id),
  reset:id=>{try{localStorage.removeItem(prefix+'state.'+id)}catch{window.dispatchEvent(new Event('mindloop-storage-error'))}},
};
type Account={profile:Profile;proof?:string};
const accounts=()=>read<Record<string,Account>>('accounts',{});
export async function passwordProof(password:string,email:string) {
  if(!globalThis.crypto?.subtle) throw new Error('Email sign-in needs a secure browser context.');
  const data=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(email+'|'+password));
  return Array.from(new Uint8Array(data),n=>n.toString(16).padStart(2,'0')).join('');
}
export function openAccount(id:string){
  const profile=accounts()[id]?.profile??(id==='signed-out'?{...demoProfile,id,name:'Guest',handle:'guest',avatar:'',email:''}:demoProfile);
  return repository.load(id)??initialState(profile,id==='demo');
}
export function createAccount(profile:Profile,proof?:string) {
  const data=accounts();
  if(data[profile.id]) throw new Error('This account already exists on this device.');
  write('accounts',{...data,[profile.id]:{profile,proof}});
  repository.save(profile.id,initialState(profile,false));
  return profile.id;
}
export function findAccount(email:string,proof:string) {
  const id='email:'+email;
  if(accounts()[id]?.proof!==proof) throw new Error('Email or password did not match a local account.');
  return id;
}
export function hasAccount(id:string){return Boolean(accounts()[id])}
export function resetLocalPassword(email:string,proof:string) {
  const id='email:'+email;
  const data=accounts();
  if(!data[id])throw new Error('No email account was found on this device.');
  write('accounts',{...data,[id]:{...data[id],proof}});
}

export function usernameError(handle:string,accountId:string):string {
  if(!/^[a-z0-9_.]{2,24}$/.test(handle))return 'Use 2–24 letters, numbers, dots, or underscores.';
  const occupied = people.some(person=>person.handle===handle && !(accountId==='demo' && person.handle===demoProfile.handle)) ||
    Object.values(accounts()).some(account=>account.profile.id!==accountId &&
      (repository.load(account.profile.id)?.profile.handle ?? account.profile.handle)===handle);
  return occupied?'That username is already taken.':'';
}
