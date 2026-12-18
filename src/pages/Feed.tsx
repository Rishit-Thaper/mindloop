import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight,Bookmark,CalendarDays,Check,ChevronRight,Clock3,Flame,Heart,MessageCircle,MoreHorizontal,Play,Send,Sparkles,Trophy,UserPlus,Zap } from 'lucide-react';
import { motion } from 'motion/react';
import { Avatar,Bar,Coin,Empty,Header,Modal,shareText,SymbolIcon } from '../components/ui';
import { currentStreak,todayWins } from '../state/economy';
import { feed,levelFor,people } from '../state/mock';
import { useStore } from '../state/store';
import type { Post } from '../state/types';
import { dayKey,shiftDay } from '../utils/date';
export function WorkoutBanner(){
  const {state}=useStore();
  const complete=Boolean(state.daily[dayKey()]);
  return <section className="workout-banner"><div>
    <div className="banner-kicker"><Sparkles size={14}/> DAILY CHALLENGE</div>
    <h2>{complete?'Workout complete':'Daily Brain Workout'}</h2>
    <p>Three quick games. A sharper scroll.</p>
    <div className="banner-meta"><span><Clock3 size={14}/> ~3 min</span><span><Zap size={14}/> Bonus XP</span><span><Coin size={14}/> +25</span></div>
    <Link to="/daily" className="button banner-button"><Play size={15} fill="currentColor"/> {complete?'View results':'Start workout'} <ArrowRight size={16}/></Link>
  </div></section>;
}
function Activity(){
  const {state}=useStore();
  return <section className="friend-activity panel"><div className="section-head"><h2>Friend activity</h2><Link to="/leaderboard?range=Friends" className="text-action">View all <ChevronRight size={15}/></Link></div>
    <div className="activity-list">
      <Link className="activity-person" to="/profile"><span className="activity-avatar own"><Avatar src={state.profile.avatar} name={state.profile.name} size={49}/><span className="activity-icon mint"><Zap size={11} fill="currentColor"/></span></span><strong>You</strong><small>Level {levelFor(state.xp)}</small></Link>
      {people.slice(0,5).map(person=><Link className="activity-person" key={person.id} to={'/user/'+person.id}><span className={'activity-avatar '+person.tone}><Avatar src={person.avatar} name={person.name} size={49}/><span className={'activity-icon '+person.tone}><SymbolIcon name={person.icon} size={11}/></span></span><strong>{person.name.split(' ')[0]}</strong><small>{person.badge}</small></Link>)}
    </div>
  </section>;
}
function SidebarCards(){
  const {state,update}=useStore();
  const level=levelFor(state.xp), xp=state.xp%240,today=dayKey();
  const recommended=people.filter(p=>p.id!=='alex'&&!state.followed.includes(p.id));
  return <aside className="feed-aside">
    <section className="panel side-card">
      <div className="section-head"><h2>Your progress</h2><Link to="/progress" className="icon-button" aria-label="View progression"><ChevronRight size={19}/></Link></div>
      <div className="level-row"><span className="icon-tile mint"><Zap size={22} fill="currentColor"/></span><div><strong>Level {level}</strong><small>{level<5?'Beginner':level<12?'Loop Explorer':'Loop Expert'}</small></div><b>{state.xp.toLocaleString()} XP</b></div>
      <Bar label="Level progress" value={xp/240*100}/><div className="progress-caption"><span>{xp} / 240 XP</span><span>Level {level+1}</span></div>
      <div className="divider"/>
      <div className="section-head streak-heading"><h3><Flame size={18} fill="currentColor"/> {currentStreak(state)}-day streak</h3><Link to="/streak" className="text-action">Details</Link></div>
      <div className="week-mini">{Array.from({length:7},(_,i)=>shiftDay(today,i-6)).map(day=>{const lit=state.streakDays.includes(day),protectedDay=state.protectedDays.includes(day);return <div key={day}><small>{new Date(day+'T12:00').toLocaleDateString('en',{weekday:'narrow'})}</small><span className={lit?'lit':protectedDay?'protected':day===today?'today':''}>{lit?<Check size={13}/>:protectedDay?<SymbolIcon name="shield" size={12}/>:<i/>}</span></div>})}</div>
    </section>
    <section className="panel side-card">
      <div className="section-head"><h2>Today’s leaderboard</h2><Link to="/leaderboard" className="text-action">View all <ChevronRight size={14}/></Link></div>
      {[...people].sort((a,b)=>b.score-a.score).slice(0,3).map((person,i)=><Link to={'/user/'+person.id} className="mini-player" key={person.id}><span className={'rank rank-'+i}>{i+1}</span><Avatar src={person.avatar} name={person.name} size={33}/><strong>{person.name}</strong><small>{person.score.toLocaleString()} pts</small></Link>)}
    </section>
    <section className="panel side-card">
      <div className="section-head"><h2>Suggested players</h2><UserPlus size={18}/></div>
      {(recommended.length?recommended:people.slice(0,2)).map(person=><div className="suggestion" key={person.id}><Link to={'/user/'+person.id}><Avatar src={person.avatar} name={person.name} size={36}/><span><strong>{person.name}</strong><small>@{person.handle}</small></span></Link><button className="button soft compact" onClick={()=>update(s=>({...s,followed:s.followed.includes(person.id)?s.followed.filter(id=>id!==person.id):[...s.followed,person.id]}))}>{state.followed.includes(person.id)?'Following':'Follow'}</button></div>)}
    </section>
    <div className="feed-footer"><Link to="/legal/terms">Terms</Link><Link to="/legal/privacy">Privacy</Link><Link to="/help">Help</Link><span>© {new Date().getFullYear()} MindLoop</span></div>
  </aside>
}
function PostCard({post}:{post:Post}){
  const {state,update,toast}=useStore();
  const [comments,setComments]=useState(false);
  const [menu,setMenu]=useState(false);
  const [draft,setDraft]=useState('');
  const own=post.author===state.profile.id;
  const person=own?state.profile:people.find(p=>p.id===post.author)??people[0];
  const profile=own?'/profile':'/user/'+person.id;
  const liked=state.liked.includes(post.id), saved=state.savedPosts.includes(post.id), followed=state.followed.includes(person.id);
  const chat=[...post.comments,...(state.comments[post.id]??[])];
  const toggle=(key:'liked'|'savedPosts')=>update(s=>({...s,[key]:s[key].includes(post.id)?s[key].filter(i=>i!==post.id):[...s[key],post.id]}));
  return <article className="post panel" id={post.id}>
    <header className="post-heading"><Link to={profile}><Avatar src={person.avatar} name={person.name}/><span><strong>{person.name}</strong><small>@{person.handle} <i>·</i> {post.time}</small></span></Link>
      {!own&&<button className={'text-action '+(followed?'muted':'')} onClick={()=>update(s=>({...s,followed:followed?s.followed.filter(id=>id!==person.id):[...s.followed,person.id]}))}>{followed?'Following':'Follow'}</button>}
      <button className="icon-button" aria-label="Post options" onClick={()=>setMenu(true)}><MoreHorizontal size={21}/></button>
    </header>
    <p className="post-copy">{post.caption}</p>
    <div className={'achievement-art '+post.tone+(post.id==='p1'?' flame-art':'')}>
      <div className="art-text"><span>{post.tag}</span><strong>{post.value}</strong><b>{post.unit}</b></div>
      {post.id!=='p1'&&<div className="art-glyph"><SymbolIcon name={post.tone==='rose'?'brain':post.tone==='mint'?'target':post.tone==='blue'?'clock':'trophy'} size={85}/></div>}
    </div>
    <div className="post-actions">
      <button className={liked?'liked':''} aria-label={liked?'Unlike post':'Like post'} aria-pressed={liked} onClick={()=>toggle('liked')}><Heart size={21} fill={liked?'currentColor':'none'}/><span>{post.likes+Number(liked)}</span></button>
      <button aria-label="View comments" onClick={()=>setComments(true)}><MessageCircle size={20}/><span>{chat.length}</span></button>
      <button aria-label="Share post" onClick={()=>void shareText(person.name+' · '+post.title,toast,window.location.origin+'/#/feed?post='+post.id)}><Send size={19}/></button>
      <button className={'post-save '+(saved?'saved':'')} aria-label={saved?'Unsave post':'Save post'} aria-pressed={saved} onClick={()=>toggle('savedPosts')}><Bookmark size={20} fill={saved?'currentColor':'none'}/></button>
    </div>
    {comments&&<Modal title="Comments" onClose={()=>setComments(false)}><div className="comment-list">{chat.length===0?<p className="muted">Be the first to comment.</p>:chat.map((c,i)=><p key={i}><strong>{c.name}</strong><br/>{c.text}</p>)}</div><form className="inline-form" onSubmit={e=>{e.preventDefault();if(!draft.trim())return;update(s=>({...s,comments:{...s.comments,[post.id]:[...(s.comments[post.id]??[]),{name:s.profile.name,text:draft.trim()}]}}));setDraft('')}}><input placeholder="Add a comment" aria-label="Add a comment" value={draft} maxLength={260} onChange={e=>setDraft(e.target.value)} required/><button className="button primary" type="submit">Post</button></form></Modal>}
    {menu&&<Modal title="Post options" onClose={()=>setMenu(false)}><div className="stack"><Link className="button soft" to={profile} onClick={()=>setMenu(false)}>View profile</Link><button className="button soft" onClick={()=>{toggle('savedPosts');setMenu(false);toast(saved?'Post removed from saved':'Post saved')}}>{saved?'Remove from saved':'Save achievement'}</button>{own&&<button className="button danger" onClick={()=>{update(s=>({...s,posts:s.posts.filter(p=>p.id!==post.id)}));setMenu(false);toast('Post removed')}}>Remove post</button>}</div></Modal>}
  </article>;
}
export function Feed(){
  const {state}=useStore();
  const [tab,setTab]=useState('For you');
  const address=new URLSearchParams(window.location.hash.split('?')[1]).get('post');
  const all=[...(state.preferences.privateProfile?[]:state.posts),...feed];
  const selected=address?all.find(x=>x.id===address):undefined;
  const list=(selected?[selected,...all.filter(p=>p.id!==address)]:all).filter(p=>tab==='Following'?state.followed.includes(p.author)||p.author===state.profile.id:tab==='Saved'?state.savedPosts.includes(p.id):true);
  return <div className="feed-layout">
    <div className="feed-main">
      <Header title="Your Feed" sub="Small wins worth sharing." actions={<Link to="/daily" className="button subtle compact today-link"><CalendarDays size={16}/> Today</Link>}/>
      <motion.div initial={{opacity:0,y:7}} animate={{opacity:1,y:0}}><WorkoutBanner/></motion.div>
      <Activity/>
      <div className="feed-filter"><div className="seg-tabs">{['For you','Following','Saved'].map(x=><button key={x} className={tab===x?'active':''} onClick={()=>setTab(x)}>{x}</button>)}</div><Link className="filter-icon icon-button" to="/leaderboard" aria-label="Leaderboard"><Trophy size={19}/></Link></div>
      <div className="post-list">{list.length?list.map(post=><PostCard key={post.id} post={post}/>):<Empty title={tab==='Saved'?'Nothing saved yet':'Your circle is quiet'} text={tab==='Saved'?'Save a milestone to find it here.':'Follow players to see their milestones here.'}/>}</div>
      <Link to="/play" className="button primary feed-mobile-action"><Play size={16} fill="currentColor"/> Play a challenge {todayWins(state).length>0&&'· '+todayWins(state).length+' today'}</Link>
    </div>
    <SidebarCards/>
  </div>;
}
