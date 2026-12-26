import {getChatGPTUser} from '../chatgpt-auth'
import {getDb} from '../../db'
import {journals} from '../../db/schema'
import {and,eq} from 'drizzle-orm'
export const dynamic='force-dynamic'
async function handle(req:Request){
 const owner=(await getChatGPTUser())?.userId || (process.env.NODE_ENV==='development'?'preview':'')
 if(!owner)return new Response(null,{status:401})
 const db=getDb(), match=eq(journals.owner,owner)
 if(req.method==='GET'){
 const row=await db.select().from(journals).where(match).get()
 return Response.json({version:row?.version||0,items:row?JSON.parse(row.data):null},{headers:{'Cache-Control':'private,no-store'}})
 }
 if(req.headers.get('content-type')!=='application/json')return new Response(null,{status:400})
 const {items,version}=await req.json() as {items:Array<{name:string,done:string[],days:number[],icon:number}>,version:number}
 const data=JSON.stringify(items)
 if(!Array.isArray(items)||data.length>400000||!items.every(i=>typeof i.name==='string'&&Array.isArray(i.done)&&Array.isArray(i.days)&&Number.isInteger(i.icon)&&i.icon>=0&&i.icon<8))return new Response(null,{status:400})
 const values={owner,data,version:version+1}
 const result=version===0?await db.insert(journals).values(values).onConflictDoNothing().run():await db.update(journals).set(values).where(and(match,eq(journals.version,version))).run()
 return new Response(null,{status:result.meta.changes?204:409})
}
export {handle as GET,handle as POST}
