import { useState } from 'react';
import { Link,useParams } from 'react-router-dom';
import { LockKeyhole,Play,Search,Zap } from 'lucide-react';
import { categories,games } from '../games/catalog';
import { difficultyFor,difficultyName } from '../games/engine';
import { Bar,Empty,Header } from '../components/ui';
import { levelFor } from '../state/mock';
import { useStore } from '../state/store';
import { GameRow } from '../components/GameLibrary';
export function Explore(){
  const [query,setQuery]=useState('');
  const [category,setCategory]=useState('All');
  const visible=games.filter(game=>(category==='All'||game.category===category)&&
    (game.name+' '+game.category).toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="page library-page">
    <Header title="All games" back="/home"/>
    <div className="search-box"><Search size={20}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search games and categories" aria-label="Search games and categories"/>{query&&<button className="text-action" type="button" onClick={()=>setQuery('')}>Clear</button>}</div>
    <div className="library-filters" role="group" aria-label="Filter the game catalog">
      {['All',...categories].map(c=><button key={c} aria-pressed={category===c} onClick={()=>setCategory(c)}>{c}</button>)}
    </div>
    {visible.length?<div className="library-rows">{visible.map(g=><GameRow key={g.id} id={g.id}/>)}</div>:<Empty title="No matching games" action={<button className="button soft" onClick={()=>{setQuery('');setCategory('All')}}>Clear filters</button>}/>}
  </div>;
}
export function GameDetails(){
  const {id}=useParams(),{state}=useStore();
  const info=games.find(g=>g.id===id);
  if(!info)return <div className="page"><Header title="Game unavailable" back="/explore"/><Empty title="This game doesn’t exist"/></div>;
  const wins=state.wins.filter(w=>w.game===info.id),diff=difficultyFor(wins.length),locked=info.level>levelFor(state.xp)&&!state.unlockedGames.includes(info.id);
  return <div className="page narrow"><Header title={info.name} sub={info.category} back="/explore"/>
    <section className="panel game-details"><div className={'tile-art '+info.tone}><span className="tile-orbit"/><span className="tile-glyph">{info.glyph}</span></div><div className="block"><p>{info.description}</p><div className="stat-grid"><div><strong>{difficultyName(diff)}</strong><small>Current difficulty</small></div><div><strong>{wins.length?Math.max(...wins.map(w=>w.score)):'—'}</strong><small>Personal best</small></div><div><strong>{wins.length}</strong><small>Completed</small></div></div>{locked?<div className="empty"><LockKeyhole size={25}/><h3>Unlocks at Level {info.level}</h3><Link to="/progress" className="button soft">View progression</Link></div>:<Link to={'/play?game='+id} className="button primary"><Play size={17} fill="currentColor"/> Play now</Link>}</div></section>
    <section className="panel block"><div className="section-head"><h2>Game progression</h2><Zap size={19}/></div><p>{wins.length>=12?'Hard difficulty unlocked.':'Complete '+((wins.length<4?4:12)-wins.length)+' more to unlock '+(wins.length<4?'Medium':'Hard')+'.'}</p><Bar value={wins.length>=12?100:wins.length<4?wins.length/4*100:(wins.length-4)/8*100} label="Game mastery"/></section>
  </div>;
}
