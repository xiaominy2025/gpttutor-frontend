import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import EngentHeader from '../EngentHeader.jsx';
import logo from '../engent-logo.png';
import MappedWorkspace from '../MappedWorkspace.jsx';
import { readWorkbook } from '../workbook.js';
import { discover } from '../discovery.js';
import { proposedMapping } from '../proposed-decision.js';
import { workbookSizeLimit } from '../model.js';
import SimulationSession from './SimulationSession.jsx';
import { openSimulation, saveSimulation } from './project-file.js';
import DecisionSupport from './DecisionSupport.jsx';
import '../style.css';
import '../workspace.css';
import './review.css';

function Review() {
  const [resultContainer, setResultContainer] = useState(null);
  const [book, setBook] = useState(null);
  const [restored, setRestored] = useState(null);
  const [notes, setNotes] = useState({ context: '', actions: '', advice: null });
  const [project, setProject] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const revision = useRef(0);
  const [pendingCorrection, setPendingCorrection] = useState(false);

  async function upload(event, saved = false) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      if (saved) {
        if (file.size > 3_100_000) throw Error('Project exceeds the local size limit.');
        const loaded = await openSimulation(await file.text());
        setBook({ file: loaded.file, bytes: loaded.bytes, sheets: loaded.sheets, revision: ++revision.current });
        setProject(loaded.workspace);
        setNotes(loaded.notes);
        setRestored(loaded.session);
        return;
      }
      if (file.size > workbookSizeLimit) throw Error('Workbook exceeds the 2 MB local limit.');
      const bytes = new Uint8Array(await file.arrayBuffer());
      const sheets = readWorkbook(bytes);
      const suggested = proposedMapping(discover(sheets), sheets);
      setRestored(null);
      setNotes({ context: '', actions: '', advice: null });
      setProject({ mapping: { ...suggested, scenarios: [] }, edits: [], confirmed: false });
      setBook({ file, bytes, sheets, revision: ++revision.current });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function updateProject(next) {
    setRestored(null);
    setProject(next);
    setNotes(prior => prior.advice ? { ...prior, advice: { ...prior.advice, key: '' } } : prior);
  }

  return <>
    <EngentHeader logoUrl={logo} pageName="Simulation Coach" navigation={<a href="https://www.engentlabs.com/explore">Explore</a>}>
      <p>Local prototype</p>
    </EngentHeader>
    <main className="simulation-review">
      <h1>Simulation Coach</h1>
      <p className="note">Local simulation workspace. Save a project to keep workbook corrections, run settings and management notes.</p>
      <label className="simulation-upload">Upload an Excel workbook
        <input type="file" accept=".xlsx" disabled={busy || pendingCorrection} onChange={event => upload(event)}/>
      </label>
      <label className="simulation-upload">Open Simulation project
        <input type="file" accept=".json" disabled={busy || pendingCorrection} onChange={event => upload(event, true)}/>
      </label>
      {book && !project.confirmed && !pendingCorrection &&
        <button type="button" onClick={() => saveSimulation(book, project, notes, null)}>Save Simulation project</button>}
      {busy && <p role="status">Reading workbook…</p>}
      {error && <p className="configuration-error" role="alert">{error}</p>}
      {book && <MappedWorkspace key={book.revision} {...book} project={project} update={updateProject}
        onCorrectionPending={setPendingCorrection} upload={<p className="file-line">{book.file.name}</p>}
        distributionPanel={(props) => <SimulationSession key={JSON.stringify([props.mapping, props.edits])}
          {...props} sourceSheets={book.sheets} {...{ book, resultContainer, pendingCorrection, restored, notes, setNotes }} save={session => saveSimulation(book, project, notes, session)}/>}/>}
      <div ref={setResultContainer}/>
      {book && !project.confirmed && <DecisionSupport {...{ notes, setNotes }}/>}
    </main>
  </>;
}

createRoot(document.getElementById('root')).render(<Review/>);
