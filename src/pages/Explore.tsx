import { useMemo,useState } from 'react';
import { Link,useParams } from 'react-router-dom';
import { ArrowRight,ChevronRight,Flame,LockKeyhole,Play,Search,Sparkles,Zap } from 'lucide-react';
import { categories,gameInfo,games,type GameId } from '../games/catalog';
import { difficultyFor,difficultyName } from '../games/engine';
import { Bar,Empty,Header } from '../components/ui';
import { levelFor,orderedGames } from '../state/mock';
import { useStore } from '../state/store';
export function GameTile({id}:{id:GameId}){
  const {state}=useStore(),info=gameInfo(id);
  const locked=info.level>levelFor(state.xp)&&!state.unlockedGames.includes(id);
  return <Link className="game-tile panel" to={'/game/'+id}>
    <div className={'tile-art '+info.tone}><span className="tile-orbit"/><span className="tile-glyph">{info.glyph}</span>{locked&&<span className="tile-lock"><LockKeyhole size={16}/></span>}</div>
    <div><strong>{info.name}</strong><small>{locked?'Unlock at Level '+info.level:info.category}</small></div><ChevronRight size={17}/>
  </Link>;
}
export function Explore(){
  const {state}=useStore();
  const [query,setQuery]=useState('');
  const [category,setCategory]=useState<string>('All');
  const visible=games.filter(game=>(category==='All'||game.category===category)&&(game.name+' '+game.category).toLowerCase().includes(query.trim().toLowerCase()));
  const recent=useMemo(()=>[...new Set(state.wins.slice().sort((a,b)=>b.day.localeCompare(a.day)).map(w=>w.game))].slice(0,4),[state.wins]);
  return <div className="page">
    <Header title="Explore" sub="Find your next favourite challenge."/>
    <label className="search-box"><Search size={20}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search games and categories" aria-label="Search games and categories"/>{query&&<button className="text-action" type="button" onClick={()=>setQuery('')}>Clear</button>}</label>
    <div className="chips category-list">{['All',...categories].map(c=><button key={c} className={category===c?'active':''} onClick={()=>setCategory(c)}>{c}</button>)}</div>
    {!query&&category==='All'&&<><Link to="/daily" className="explore-banner"><span className="icon-tile"><Sparkles size={27}/></span><span><strong>Daily Brain Workout</strong><small>3 games · bonus XP and MindCoins</small></span><ArrowRight size={21}/></Link>
    <section className="page-section"><div className="section-head"><h2>Featured games</h2><Flame size={20}/></div><div className="tiles-grid">{(['math','visual','logic','reaction'] as GameId[]).map(id=><GameTile key={id} id={id}/>)}</div></section>
    <section className="page-section"><h2>Recommended for you</h2><div className="tiles-grid">{orderedGames(state).slice(0,4).map(g=><GameTile key={g.id} id={g.id}/>)}</div></section>
    <section className="page-section"><h2>Trending challenges</h2><div className="tiles-grid">{(['pattern','odd','match'] as GameId[]).map(id=><GameTile key={id} id={id}/>)}</div></section>
    {recent.length>0&&<section className="page-section"><h2>Recently played</h2><div className="tiles-grid">{recent.map(id=><GameTile key={id} id={id}/>)}</div></section>}
    {orderedGames(state).some(g=>g.level>1)&&<section className="page-section"><h2>Newly unlocked</h2><div className="tiles-grid">{orderedGames(state).filter(g=>g.level>1).map(g=><GameTile key={g.id} id={g.id}/>)}</div></section>}</>}
    <section className="page-section"><h2>{category==='All'?'All games':category}</h2>{visible.length?<div className="tiles-grid">{visible.map(g=><GameTile key={g.id} id={g.id}/>)}</div>:<Empty title="No matching games" text="Try a game name or a different category." action={<button className="button soft" onClick={()=>{setQuery('');setCategory('All')}}>Clear filters</button>}/>}</section>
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
