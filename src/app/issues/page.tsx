"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {supabase} from "@/lib/supabase";
import IssueInbox from "@/components/IssueInbox";
export default function TenantRepliesPage(){
 const router=useRouter();const [labels,setLabels]=useState<Record<string,string>|null>(null),[error,setError]=useState("");
 useEffect(()=>{(async()=>{
  const {data:{session}}=await supabase.auth.getSession();if(!session){router.push('/auth/login');return;}
  const {data:landlord,error:accessError}=await supabase.rpc('my_landlord_id');if(accessError)throw accessError;if(!landlord){router.push('/tenant');return;}
  const {data,error}=await supabase.from('tenants').select('id,full_name,houses(code)').eq('landlord_id',landlord).order('full_name');if(error)throw error;
  setLabels(Object.fromEntries((data||[]).map((t:any)=>[t.id,`${t.full_name} · ${(Array.isArray(t.houses)?t.houses[0]:t.houses)?.code||'Property'}`])));
 })().catch(e=>setError(e.message));},[router]);
 return <div className="min-h-screen bg-slate-50"><header className="bg-white border-b"><div className="max-w-4xl mx-auto p-4 flex flex-wrap items-center gap-4"><Link href="/dashboard" className="text-emerald-700">← Dashboard</Link><h1 className="font-bold">Tenant replies</h1></div></header><main className="max-w-4xl mx-auto p-4 space-y-4"><p className="text-sm text-slate-600">Reported issues, tenant follow-ups and your responses.</p>{error?<p role="alert" className="text-red-700">{error}</p>:labels?<IssueInbox manager tenantLabels={labels}/>:<p>Loading conversations…</p>}</main></div>;
}
