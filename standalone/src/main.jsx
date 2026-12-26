import React, {useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {createClient} from '@supabase/supabase-js'
import Ritual from './Ritual'
import './globals.css'

const url=import.meta.env.VITE_SUPABASE_URL
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const db=url && key && createClient(url,key)

function journal(owner){
  return async (_,options)=>{
    const table=db.from('ritual_journals')
    if(options.method!=='POST'){
      const {data,error}=await table.select('items,version').eq('owner',owner).maybeSingle()
      if(error) throw error
      return Response.json(data??{items:null,version:0})
    }
    const {items,version}=JSON.parse(options.body)
    const row={owner,items,version:version+1}
    const query=version===0?table.insert(row):table.update(row).eq('owner',owner).eq('version',version)
    const {data,error}=await query.select('version').maybeSingle()
    if(error && error.code!=='23505') throw error
    return new Response(null,{status:data?204:409})
  }
}
function App(){
  const [user,setUser]=useState(undefined)
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  useEffect(()=>{
    const {data}=db.auth.onAuthStateChange((event,session)=>{
      setUser(session?.user.id??null)
      if(event==='SIGNED_OUT')setMessage('')
    })
    return ()=>data.subscription.unsubscribe()
  },[])
  async function login(e){
    e.preventDefault()
    setBusy(true)
    try{
      const {error}=await db.auth.signInWithOtp({email:e.currentTarget.email.value.trim(),options:{emailRedirectTo:location.origin}})
      setMessage(error?error.message:'Check your email and open the sign-in link on this device.')
    }catch{setMessage('Unable to connect. Please try again.')}
    finally{setBusy(false)}
  }
  if(user===undefined)return <main>Loading…</main>
  if(user)return <Ritual key={user} request={journal(user)} logout={()=>db.auth.signOut({scope:'local'})}/>
  return <main><section className="hero"><h1>Ritual</h1><p>Your daily habits</p></section>
    <form style={{maxWidth:380,margin:'48px auto'}} onSubmit={login}>
    <h2>Sign in or create an account</h2><p>Get a private sign-in link by email.</p>
    <label>Email address<input name="email" type="email" autoComplete="email" required/></label>
    <button className="primary" disabled={busy}>{busy?'Sending…':'Email me a link'}</button>
    <p role="status">{message}</p></form></main>
}
createRoot(document.getElementById('root')).render(db?<App/>:<main>Supabase connection settings are missing.</main>)
