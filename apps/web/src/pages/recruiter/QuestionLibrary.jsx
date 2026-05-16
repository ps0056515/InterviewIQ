import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api.js";

export default function QuestionLibrary() {
  const [items, setItems] = useState([]);
  const [round, setRound] = useState("coding");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");

  function load() {
    api("/api/v1/library/questions").then((d) => setItems(d.items || []));
  }

  useEffect(() => { load(); }, []);

  async function add() {
    await api("/api/v1/library/questions", { method: "POST", body: { round, title, text, difficulty: "mid" } });
    setTitle(""); setText(""); load();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-ink">Question library</h1>
      <p className="text-sm text-slate">HackerEarth-style item bank</p>
      <div className="rounded border bg-white p-4 space-y-2 text-sm">
        <select value={round} onChange={(e) => setRound(e.target.value)} className="rounded border px-2 py-1">
          <option value="coding">coding</option><option value="system_design">system_design</option><option value="behavioural">behavioural</option>
        </select>
        <input className="w-full rounded border px-2 py-1" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea className="w-full rounded border px-2 py-1" rows={2} placeholder="Question text" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="button" className="rounded bg-ocean px-3 py-1 text-xs font-bold text-white" onClick={add}>Add</button>
      </div>
      <ul className="text-sm space-y-2">{items.map((q) => (
        <li key={q.id} className="rounded border border-border bg-stone p-2"><span className="font-bold">{q.title}</span> · {q.round}<p className="text-xs">{q.text}</p></li>
      ))}</ul>
      <Link to="/recruiter/pipeline" className="text-sm text-ocean">Pipeline</Link>
    </div>
  );
}
