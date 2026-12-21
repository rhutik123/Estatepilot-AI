import {useEffect, useState} from "react"
import {createRoot} from "react-dom/client"
import {Building2, RefreshCw} from "lucide-react"
import {checkHealth} from "./health"
import "./style.css"

function App(){
  const [online,setOnline] = useState<boolean>()
  async function refresh(){
    setOnline(undefined)
    setOnline(await checkHealth())
  }
  useEffect(()=>{void refresh()},[])
  return <main className="min-h-screen grid place-items-center p-6">
    <section className="bg-white max-w-md w-full rounded-2xl p-8 shadow-sm border border-slate-200">
      <Building2 className="bg-teal-800 text-white rounded-xl p-2 mb-6" size={48}/>
      <h1 className="text-3xl font-bold tracking-tight">EstatePilot AI</h1>
      <p className="text-slate-600 mt-2">Local sales workspace</p>
      <div className="flex justify-between items-center border-t border-slate-200 mt-6 pt-6">
        <span role="status">{online === undefined ? "Checking API…" : online ? "API connected" : "API unavailable"}</span>
        <button disabled={online===undefined} onClick={refresh}><RefreshCw size={16}/> Check again</button>
      </div>
    </section>
  </main>
}
createRoot(document.getElementById("root")!).render(<App/>)
