import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import EngentHeader from '../EngentHeader.jsx';
import logo from '../engent-logo.png';
import MappedWorkspace from '../MappedWorkspace.jsx';
import { readWorkbook } from '../workbook.js';
import { initialSimulationMapping } from './initial-mapping.js';
import { workbookSizeLimit } from '../model.js';
import SimulationSession from './SimulationSession.jsx';
import { openSimulation, saveSimulation } from './project-file.js';
import { useWorkspaceTooltips } from '../workspace-tooltips.js';
import IconAction from '../IconAction.jsx';
import SimulationGroups, { simulationViews } from './SimulationGroups.jsx';
import DecisionSupport from './DecisionSupport.jsx';
import { defaultSimulationRuns } from './run-settings.js';
import '../style.css';
import '../workspace.css';
import './review.css';

function Review() {
  useWorkspaceTooltips();
  const [fileToolbar, setFileToolbar] = useState(null);
  const workbookInput = useRef(null);
  const projectInput = useRef(null);
  const [book, setBook] = useState(null);
  const [restored, setRestored] = useState(null);
  const [runRequest, setRunRequest] = useState(0);
  const [exploration, setExploration] = useState(null);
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
        setRunRequest(0);
        setNotes(loaded.notes);
        setRestored(loaded.session);
        setExploration(loaded.session?.view ?? loaded.workspace.simulationView ?? null);
        return;
      }
      if (file.size > workbookSizeLimit) throw Error('Workbook exceeds the 2 MB local limit.');
      const bytes = new Uint8Array(await file.arrayBuffer());
      const sheets = readWorkbook(bytes);
      const mapping = initialSimulationMapping(sheets);
      setRestored(null);
      setNotes({ context: '', actions: '', advice: null });
      setProject({ mapping, edits: [], confirmed: false });
      setExploration(null);
      setRunRequest(0);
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

  function newProject() {
    if (book && !window.confirm('Start a new project? Save the current project first if you want to keep its changes.')) return;
    setBook(null);
    setProject(null);
    setRestored(null);
    setNotes({ context:'', actions:'', advice:null });
    setError('');
  }
  const fileLine = <div className="file-line">
    <IconAction icon="upload" label="Upload workbook" disabled={busy || pendingCorrection} onClick={() => workbookInput.current.click()}/>
    <div>{book?.file.name ?? 'Upload an economic model'}
      <p>{busy ? 'Opening…' : book ? (project.confirmed ? 'Mappings confirmed' : 'Review the suggested setup') :
        'Ordinary .xlsx workbook'}</p></div>
  </div>;

  return <>
    <EngentHeader logoUrl={logo} pageName="Simulation Coach" navigation={<a href="https://www.engentlabs.com/explore">Explore</a>}>
      <p>Local prototype</p>
    </EngentHeader>
    <main className="simulation-review">
      <div className="workbench-top">
        <h1>Simulation Coach</h1>
        <div className="toolbar project-toolbar" role="group" aria-label="Project files">
          <IconAction icon="plus" label="New project" onClick={newProject} disabled={busy || pendingCorrection}/>
          <IconAction icon="folderOpen" label="Open project" onClick={() => projectInput.current.click()} disabled={busy || pendingCorrection}/>
          {(!book || !project.confirmed) && <IconAction icon="save" label="Save Simulation project"
            disabled={!book || busy || pendingCorrection} onClick={() => saveSimulation(book, {...project, simulationView:exploration}, notes, null)}/>}
          <div className="simulation-file-actions" ref={setFileToolbar}/>
          {!book && <><IconAction icon="spreadsheet" label="Export Excel" disabled/><IconAction icon="document" label="Print PDF Decision Report" disabled/></>}
        </div>
      </div>
      <input hidden ref={workbookInput} type="file" aria-label="Upload an Excel workbook" accept=".xlsx" onChange={event => upload(event)}/>
      <input hidden ref={projectInput} type="file" aria-label="Open Simulation project" accept=".json" onChange={event => upload(event, true)}/>
      {!book && fileLine}
      {!book && <p className="note">Solver add-in formulas need a compatible teaching copy.</p>}
      {error && <p className="configuration-error" role="alert">{error}</p>}
      {book && <MappedWorkspace key={book.revision} {...book} project={project} update={updateProject}
        onCorrectionPending={setPendingCorrection} upload={fileLine} onSimulationRun={() => setRunRequest(count => count + 1)}
        renderSimulationGroups={props => <>
          <SimulationGroups {...props}/>
          {!project.confirmed && <DecisionSupport slots={props.slots} {...{ notes, setNotes, fileToolbar }}/>}
        </>} simulationViews={simulationViews}
        distributionPanel={(props) => <SimulationSession key={JSON.stringify([props.mapping, props.edits])}
          {...props} exploration={exploration} setExploration={setExploration} runRequest={runRequest} drawText={project.simulationRuns ?? defaultSimulationRuns}
          seedText={project.simulationSeed ?? ''} sourceSheets={book.sheets} {...{ book, pendingCorrection, restored, notes, setNotes, fileToolbar }} save={session => saveSimulation(book, project, notes, session)}/>}/>}

    </main>
  </>;
}

createRoot(document.getElementById('root')).render(<Review/>);
