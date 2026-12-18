import { useCallback,useEffect,useRef,useState } from 'react';
import { Link,useLocation,useSearchParams } from 'react-router-dom';
import { ArrowDown,ArrowUp,ChevronDown,ChevronUp,Gamepad2,Sparkles } from 'lucide-react';
import { GameRound } from '../components/GameRound';
import { generate,nextUnique,difficultyFor,fingerprint,type Challenge,type Difficulty } from '../games/engine';
import { games,type GameId } from '../games/catalog';
import { orderedGames } from '../state/mock';
import { useStore } from '../state/store';
import type { State } from '../state/types';
import { uid } from '../utils/date';
function forPractice(challenge:Challenge) {
  if (/^(daily|duel|boss):/.test(challenge.id)) return {...challenge,id:'practice:'+challenge.id};
  return challenge;
}
function round(state:State,index:number,requested:GameId|null,recent:Challenge[]){
  const catalog=orderedGames(state);
  const list=requested?[...catalog.filter(g=>g.id===requested),...catalog.filter(g=>g.id!==requested)]:catalog;
  const game=list[index%list.length].id;
  const difficulty=difficultyFor(state.wins.filter(w=>w.game===game).length);
  return nextUnique(game,difficulty,uid(),[...state.wins.slice(0,40).map(w=>w.fingerprint),...recent.map(fingerprint)]);
}
function GameFeed({initialGame,seed,difficulty,saved}:{initialGame:GameId|null;seed:string|null;difficulty:Difficulty;saved:Challenge|undefined}){
  const {state}=useStore();
  const [list,setList]=useState(()=>{const rows:Challenge[]=[];for(let i=0;i<5;i++)rows.push(i===0&&saved?forPractice(saved):i===0&&initialGame&&seed?forPractice(generate(initialGame,difficulty,seed)):round(state,i,initialGame,rows));return rows});
  const [index,setIndex]=useState(0);
  const [replays,setReplays]=useState<Record<string,number>>({});
  const viewport=useRef<HTMLDivElement>(null);
  const pending=useRef(false);
  const touch=useRef<{x:number;y:number;index:number}|null>(null);
  const wheel=useRef({distance:0,last:0,lockedUntil:0});

  useEffect(()=>{
    if(index<list.length-2)return;
    setList(previous=>{const rows=[...previous];for(let i=0;i<3;i++)rows.push(round(state,rows.length,initialGame,rows.slice(-8)));return rows});
  },[index,list.length,initialGame,state]);
  const go=useCallback((position:number)=>{
    const container=viewport.current;
    if(!container)return;
    const target=Math.max(0,Math.min(container.children.length-1,position));
    const element=container.children[target] as HTMLElement|undefined;
    if(element)container.scrollTo({top:element.offsetTop,behavior:state.preferences.reduced?'instant':'smooth'});
  },[state.preferences.reduced]);
  const scroll=(offset:number)=>go(index+offset);
  useEffect(()=>{
    const container=viewport.current;
    if(!container)return;
    const handleWheel=(event:WheelEvent)=>{
      if(event.ctrlKey||Math.abs(event.deltaX)>=Math.abs(event.deltaY))return;
      const control=event.target instanceof Element&&event.target.closest('input, textarea, select');
      if(control)return;
      const overflow=event.target instanceof Element?event.target.closest('.game-body'):null;
      if(overflow&&overflow.scrollHeight>overflow.clientHeight+3&&(event.deltaY>0?
        overflow.scrollTop<overflow.scrollHeight-overflow.clientHeight-2:overflow.scrollTop>0))return;
      event.preventDefault();
      const now=performance.now();
      const gesture=wheel.current;
      if(now<gesture.lockedUntil)return;
      if(now-gesture.last>180||Math.sign(gesture.distance)!==Math.sign(event.deltaY))gesture.distance=0;
      gesture.last=now;
      gesture.distance+=event.deltaMode===0?event.deltaY:event.deltaY*25;
      if(Math.abs(gesture.distance)<28)return;
      const direction=Math.sign(gesture.distance);
      gesture.distance=0;
      gesture.lockedUntil=now+470;
      go(Math.round(container.scrollTop/container.clientHeight)+direction);
    };
    container.addEventListener('wheel',handleWheel,{passive:false});
    return ()=>container.removeEventListener('wheel',handleWheel);
  },[go]);
  return <div className="play-layout">
    <div className="play-header"><div><Gamepad2 size={20}/><h1>Play</h1></div><Link to="/daily" className="button subtle compact"><Sparkles size={15}/> Daily</Link></div>
    <div className="play-stage">
      <div className="play-viewport" ref={viewport} aria-label="Swipe between challenges" tabIndex={0} onTouchStart={e=>{
        touch.current=null;
        if(e.touches.length!==1||e.target instanceof Element&&e.target.closest('button,input,textarea,select,a'))return;
        const point=e.touches[0];
        touch.current={x:point.clientX,y:point.clientY,index};
      }} onTouchEnd={e=>{
        const start=touch.current;
        touch.current=null;
        if(!start||!e.changedTouches.length)return;
        const point=e.changedTouches[0],dy=start.y-point.clientY,dx=start.x-point.clientX;
        if(Math.abs(dy)>46&&Math.abs(dy)>1.25*Math.abs(dx))go(start.index+Math.sign(dy));
      }} onTouchCancel={()=>{touch.current=null}} onKeyDown={e=>{if(e.target!==viewport.current)return;if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();scroll(e.key==='ArrowDown'?1:-1)}}} onScroll={()=>{
        if(pending.current)return;
        pending.current=true;
        requestAnimationFrame(()=>{if(viewport.current)setIndex(Math.round(viewport.current.scrollTop/viewport.current.clientHeight));pending.current=false});
      }}>
        {list.map((challenge,i)=><div className="snap-game" key={challenge.id} inert={i!==index}>
          <GameRound challenge={challenge} key={replays[challenge.id]??0} active={i===index} next={()=>scroll(1)} replay={()=>setReplays(r=>({...r,[challenge.id]:(r[challenge.id]??0)+1}))}/>
        </div>)}
      </div>
      <div className="play-arrows"><button className="icon-button" aria-label="Previous challenge" disabled={index===0} onClick={()=>scroll(-1)}><ChevronUp size={22}/></button><button className="icon-button" aria-label="Next challenge" onClick={()=>scroll(1)}><ChevronDown size={22}/></button></div>
    </div>
    <div className="play-foot"><span><ArrowUp size={13}/> Swipe for the next challenge</span><span>{index+1} <ArrowDown size={13}/></span></div>
  </div>;
}
export function Play(){
  const [query]=useSearchParams();
  const loc=useLocation();
  const {state}=useStore();
  const saved=state.savedChallenges.find(c=>c.id===query.get('saved'));
  const requested=games.find(g=>g.id===query.get('game')&&orderedGames(state).some(item=>item.id===g.id))?.id??null;
  const level=Number(query.get('difficulty'));
  const difficulty=(level===2||level===3?level:1) as Difficulty;
  return <GameFeed key={loc.key+loc.search} initialGame={saved?.game??requested} seed={query.get('seed')} difficulty={difficulty} saved={saved}/>;
}
