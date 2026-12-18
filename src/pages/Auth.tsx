import { useState } from 'react';
import { Link,useNavigate,useParams } from 'react-router-dom';
import { ArrowLeft,ArrowRight,Check,Chrome,Mail,Smartphone,Sparkles,UserRound } from 'lucide-react';
import { motion } from 'motion/react';
import { Bar,Brand } from '../components/ui';
import { categories,type Category } from '../games/catalog';
import { createAccount,findAccount,hasAccount,passwordProof,repository,resetLocalPassword } from '../services/repository';
import { native } from '../services/native';
import { apps,goals } from '../state/mock';
import { useStore } from '../state/store';
import type { Onboarding } from '../state/types';
function personal(id:string,name:string,email:string){
  return {id,name,handle:name.toLowerCase().replace(/[^a-z0-9]+/g,'.').replace(/^\.|\.$/g,'')||'looper',email,bio:'',avatar:'',theme:'mint'};
}
export function Auth(){
  const navigate=useNavigate();
  const {mode}=useParams();
  const {select,toast}=useStore();
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [name,setName]=useState('');
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  const [resetCode,setResetCode]=useState('');
  const [code,setCode]=useState('');
  const form=mode==='login'||mode==='signup'||mode==='forgot';
  const title=mode==='signup'?'Create your account':mode==='login'?'Welcome back':mode==='forgot'?'Reset your password':'Make every scroll count.';
  const move=(id:string,signUp:boolean)=>{select(id);navigate(signUp?'/onboarding':'/home',{replace:true})};
  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    setError('');
    setLoading(true);
    const address=email.toLowerCase().trim();
    try{
      if(mode==='forgot'){
        if(!hasAccount('email:'+address))throw new Error('No email account was found on this device.');
        if(!resetCode){setResetCode(String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000));return}
        if(code!==resetCode)throw new Error('Enter the simulated reset code shown above.');
        resetLocalPassword(address,await passwordProof(password,address));
        setResetCode('');setCode('');setPassword('');toast('Local password updated');navigate('/welcome/login');return;
      }
      if(mode==='login'&&address==='alex@mindloop.demo'&&password==='mindloop'){move('demo',false);return}
      const proof=await passwordProof(password,address);
      if(mode==='signup')move(createAccount(personal('email:'+address,name.trim(),address),proof),true);
      else move(findAccount(address,proof),false);
    }catch(e){setError(e instanceof Error?e.message:'Could not open your account. Try again.')}
    finally{setLoading(false)}
  }
  function provider(kind:'Google'|'Apple'){
    try {
      const id='simulation:'+kind.toLowerCase();
      if(hasAccount(id)){move(id,!repository.load(id)?.onboarding);return}
      createAccount(personal(id,kind==='Google'?'Taylor Reed':'Jamie Park',kind.toLowerCase()+'@mindloop.demo'));
      toast(kind+' sign-in simulated');move(id,true);
    }catch(e){setError(e instanceof Error?e.message:'Could not create the demo account.')}
  }
  function guest(){
    const id=hasAccount('guest')?'guest':createAccount(personal('guest','Guest Looper',''));
    move(id,!repository.load(id)?.onboarding);
  }
  return <div className="auth-layout"><aside className="auth-art"><Brand/><div><span className="banner-kicker"><Sparkles size={16}/> MINDLOOP</span><h2>Change what you scroll.</h2><p>Short brain games, shared wins, and a little more intention.</p></div></aside>
    <main className="auth-main"><div className="auth-body">
      <Brand/>
      {form&&<Link className="text-action auth-back" to="/welcome"><ArrowLeft size={17}/> Welcome</Link>}
      <motion.div key={mode??'welcome'} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
      <h1>{title}</h1>
      {form?<form className="form-stack" onSubmit={submit}>
        {mode==='signup'&&<label>Display name<input autoComplete="name" placeholder="Your name" value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={40}/></label>}
        <label>Email<input type="email" autoComplete="email" placeholder="you@example.com" required value={email} onChange={e=>{setEmail(e.target.value);setResetCode('');setCode('')}}/></label>
        {mode!=='forgot'&&<label>Password<input type="password" autoComplete={mode==='signup'?'new-password':'current-password'} required minLength={mode==='signup'?6:undefined} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)} placeholder={mode==='signup'?'At least 6 characters':'Enter your password'}/></label>}
        {mode==='login'&&<Link className="text-action" to="/welcome/forgot">Forgot password?</Link>}
        {error&&<p className="error-text" role="alert">{error}</p>}
        {mode==='forgot'&&resetCode&&<><p role="status" className="panel block">Simulated reset code <strong>{resetCode}</strong>. The prototype sends no email.</p><label>Reset code<input inputMode="numeric" value={code} onChange={e=>setCode(e.target.value)} required pattern="[0-9]{6}"/></label><label>New password<input type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={6}/></label></>}
        <button className="button primary" type="submit" disabled={loading}>{loading?'Working…':mode==='signup'?'Create account':mode==='forgot'?(resetCode?'Set new password':'Request password reset'):'Log in'}</button>
        {mode==='login'&&<small>Demo login · alex@mindloop.demo / mindloop</small>}
        {mode==='signup'?<Link className="text-action" to="/welcome/login">Log in instead</Link>:mode==='forgot'?<Link className="text-action" to="/welcome/login">Back to login</Link>:<Link className="text-action" to="/welcome/signup">Create account</Link>}
      </form>:<><p className="auth-description">Don’t quit scrolling. Change what you scroll.</p>
      <div className="auth-actions">
        <button className="button soft" onClick={()=>provider('Google')}><Chrome size={19}/> Sign in with Google</button>
        <button className="button soft" onClick={()=>provider('Apple')}><Smartphone size={19}/> Sign in with Apple</button>
        <Link className="button soft" to="/welcome/login"><Mail size={19}/> Continue with email</Link>
        <Link className="button primary" to="/welcome/signup">Create account <ArrowRight size={17}/></Link>
        <button className="button subtle" onClick={guest}><UserRound size={17}/> Continue as guest</button>
        <button className="text-action demo-button" onClick={()=>move('demo',false)}>Explore populated demo</button>
      </div>{error&&<p className="error-text" role="alert">{error}</p>}<small className="muted">Sign-in is simulated and stored on this device.</small></>}
      </motion.div>
      <footer className="auth-footer"><Link to="/legal/terms">Terms</Link><Link to="/legal/privacy">Privacy</Link></footer>
    </div></main>
  </div>;
}
const questions=[
  {title:'What’s your primary goal?',help:'We’ll use it to tune your first game feed.'},
  {title:'How much time do you spend scrolling?',help:'An estimate for a typical day is fine.'},
  {title:'What do you like to play?',help:'Choose as many categories as you like.'},
  {title:'How long should your daily practice be?',help:'You can change your target later.'},
  {title:'Which apps distract you?',help:'Choose any apps you’d like to be more intentional about.'},
  {title:'Set up smart interruptions',help:'App monitoring needs optional native permission in a future mobile app. MindLoop on the web only simulates the permission and the interruption.'}
];
const recommended:Record<string,Category[]>={'Improve memory':['Memory'],'Practise logical reasoning':['Logic','Mathematics'],'Improve focus':['Attention','Visual perception'],'Learn new things':['Vocabulary','General knowledge'],'Reduce social media usage':['Attention','Reaction speed'],'Have fun':['Logic','Memory']};
export function OnboardingPage(){
  const navigate=useNavigate();
  const {state,update,toast}=useStore();
  const [step,setStep]=useState(0);
  const [choice,setChoice]=useState<Onboarding>(()=>state.onboarding??{goal:'',scrolling:'',categories:[],duration:0,apps:[],monitor:false});
  const [pending,setPending]=useState(false);
  const [issue,setIssue]=useState('');
  const valid=[!!choice.goal,!!choice.scrolling,true,!!choice.duration,true,true][step];
  const options=step===0?goals:step===1?['Less than 30 minutes','30–60 minutes','1–2 hours','2–4 hours','More than 4 hours']:step===2?categories:step===3?['3 minutes','5 minutes','10 minutes','15 minutes']:step===4?apps:['Enable simulated permission','Maybe later'];
  function isSelected(option:string){
    return [choice.goal===option,choice.scrolling===option,choice.categories.includes(option as Category),choice.duration===parseInt(option),choice.apps.includes(option),choice.monitor&&option.startsWith('Enable')||!choice.monitor&&option==='Maybe later'][step];
  }
  function selectOption(option:string){
    if(step===0)setChoice(c=>({...c,goal:option}));
    if(step===1)setChoice(c=>({...c,scrolling:option}));
    if(step===2)setChoice(c=>({...c,categories:c.categories.includes(option as Category)?c.categories.filter(x=>x!==option):[...c.categories,option as Category]}));
    if(step===3)setChoice(c=>({...c,duration:parseInt(option)}));
    if(step===4)setChoice(c=>({...c,apps:c.apps.includes(option)?c.apps.filter(x=>x!==option):[...c.apps,option]}));
    if(step===5)setChoice(c=>({...c,monitor:option.startsWith('Enable')}));
  }
  async function next(){
    if(step<5){setStep(s=>s+1);return}
    setPending(true);setIssue('');
    try{
      const permission=choice.monitor&&await native.requestMonitoringPermission();
      update(s=>({...s,favoriteCategories:undefined,onboarding:{...choice,monitor:permission,categories:choice.categories.length?choice.categories:recommended[choice.goal]??[]},preferences:{...s.preferences,monitor:permission,apps:choice.apps,goal:{'Less than 30 minutes':20,'30–60 minutes':30,'1–2 hours':45,'2–4 hours':60,'More than 4 hours':90}[choice.scrolling]??45}}));
      toast('Your first game feed is ready');navigate('/play',{replace:true});
    }catch{setIssue('Permission preview could not start. Try again or choose Maybe later.')}
    finally{setPending(false)}
  }
  return <main className="onboarding"><div className="onboarding-card panel"><Brand/><div className="onboarding-nav"><button className="icon-button" aria-label="Previous onboarding step" onClick={()=>step?setStep(s=>s-1):navigate('/welcome')}><ArrowLeft size={19}/></button><span>Step {step+1} of 6</span></div><Bar value={(step+1)/6*100} label="Onboarding progress"/><motion.div key={step} initial={{opacity:0,x:8}} animate={{opacity:1,x:0}}><h1>{questions[step].title}</h1><p>{questions[step].help}</p><div className="onboarding-options">{options.map(o=><button className={isSelected(o)?'active':''} key={o} aria-pressed={isSelected(o)} onClick={()=>selectOption(o)}><span>{o}</span>{isSelected(o)&&<Check size={18}/>}</button>)}</div></motion.div>{issue&&<p className="error-text" role="alert">{issue}</p>}<button className="button primary" disabled={!valid||pending} onClick={()=>void next()}>{pending?'Saving…':step===5?'Start playing':'Continue'} <ArrowRight size={17}/></button></div></main>;
}
