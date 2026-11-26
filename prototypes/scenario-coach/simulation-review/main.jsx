import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import EngentHeader from '../EngentHeader.jsx';
import logo from '../engent-logo.png';
import MappedWorkspace from '../MappedWorkspace.jsx';
import { readWorkbook } from '../workbook.js';
import { discover } from '../discovery.js';
import { proposedMapping } from '../proposed-decision.js';
import { workbookSizeLimit } from '../model.js';
import DistributionPanel from './DistributionPanel.jsx';
import ResultsPreview from './ResultsPreview.jsx';
import '../style.css';
import '../workspace.css';
import './review.css';

function Review() {
  const [book, setBook] = useState(null);
  const [project, setProject] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const revision = useRef(0);
  const [pendingCorrection, setPendingCorrection] = useState(false);

  async function upload(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      if (file.size > workbookSizeLimit) throw Error('Workbook exceeds the 2 MB local limit.');
      const bytes = new Uint8Array(await file.arrayBuffer());
      const sheets = readWorkbook(bytes);
      const suggested = proposedMapping(discover(sheets), sheets);
      setProject({ mapping: { ...suggested, scenarios: [] }, edits: [], confirmed: false });
      setBook({ file, bytes, sheets, revision: ++revision.current });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <EngentHeader logoUrl={logo} pageName="Simulation Coach" navigation={<a href="https://www.engentlabs.com/explore">Explore</a>}>
      <p>Local prototype</p>
    </EngentHeader>
    <main className="simulation-review">
      <h1>Simulation Coach</h1>
      <p className="note">Configuration prototype. Workbook edits and confirmations last for this session.</p>
      <label className="simulation-upload">Upload an Excel workbook
        <input type="file" accept=".xlsx" disabled={busy || pendingCorrection} onChange={upload}/>
      </label>
      {busy && <p role="status">Reading workbook…</p>}
      {error && <p className="configuration-error" role="alert">{error}</p>}
      {book && <MappedWorkspace key={book.revision} {...book} project={project} update={setProject}
        onCorrectionPending={setPendingCorrection} upload={<p className="file-line">{book.file.name}</p>}
        distributionPanel={(props) => <DistributionPanel key={JSON.stringify([props.mapping, props.edits])} {...props}/>}/>}
      <ResultsPreview/>
    </main>
  </>;
}

createRoot(document.getElementById('root')).render(<Review/>);
