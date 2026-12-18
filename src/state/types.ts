import type { Category, GameId } from '../games/catalog';
import type { Challenge, Result } from '../games/engine';
export type Profile = {id:string;name:string;handle:string;bio:string;email:string;avatar:string;theme:string};
export type Onboarding = {goal:string;scrolling:string;categories:Category[];duration:number;apps:string[];monitor:boolean};
export type Preferences = {themeVersion?:1;theme:'light'|'dark'|'system';sound:boolean;haptics:boolean;reduced:boolean;privateProfile:boolean;monitor:boolean;apps:string[];start:string;end:string;frequency:string;snooze:number;bypass:boolean;breathing:boolean;goal:number;notifications:Record<string,boolean>};
export type Transaction = {id:string;label:string;amount:number;date:string};
export type Post = {id:string;author:string;title:string;caption:string;tag:string;value:string;unit:string;tone:string;likes:number;time:string;comments:{name:string;text:string}[]};
export type Notice = {id:string;type:string;person?:string;text:string;time:string;route:string;read:boolean};
export type DailyRecord = {score:number;accuracy:number;elapsed:number;xp:number;coins:number;streak:number};
export type State = {
  profile:Profile; onboarding:Onboarding|null; preferences:Preferences;
  favoriteCategories?:Category[];
  xp:number; coins:number; wins:Result[]; claims:string[]; transactions:Transaction[];
  streakDays:string[]; protectedDays:string[]; daily:Record<string,DailyRecord>;
  inventory:Record<string,number>; unlockedGames:GameId[]; activeRewards:string[]; achievements:string[];
  followed:string[]; liked:string[]; savedPosts:string[]; savedChallenges:Challenge[]; posts:Post[];
  comments:Record<string,{name:string;text:string}[]>; notices:Notice[];
  decisions:{app:string;action:'play'|'continue';at:number}[];
};
