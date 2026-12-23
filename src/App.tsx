import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowDownToLine, ArrowRight, Check, CheckCheck, CircleAlert, Clapperboard, FileText, Files, FolderOpen, History, Image, Info, Link2, LoaderCircle, Minus, Music, Plus, RotateCcw, Scaling, Settings2, ShieldCheck, Square, Trash2, X } from 'lucide-react';
import type { AppState, Capabilities, FormaBridge, Gallery, Job, PageSize, UpdateState } from './types';
import { displayError, displayFormat, formatBytes, pageSizeOptions } from './utils';
import { createPreviewBridge } from './preview';
import { FormaMark } from './components/Brand';
import { coverScale, cropBackground, loadBackground, storeBackground } from './background';
import BackgroundDialog, { type BgChoice } from './components/BackgroundDialog';
import wing from './assets/wing.png';
import wingSolid from './assets/wing-solid.png';
import wingSolidWhite from './assets/wing-solid-white.png';
import JobRow from './components/JobRow';
import Modal from './components/Modal';
import OptionsDialog from './components/OptionsDialog';
import SettingsDialog from './components/SettingsDialog';

const previewMode = import.meta.env.DEV && !window.forma;
if (previewMode) window.forma = createPreviewBridge();

type View = 'all' | 'image' | 'document' | 'video' | 'pdf' | 'history';
const BG_CHOICE_KEY = 'forma-bg-choice';
type DialogState = { type: 'settings' } | { type: 'background' } | { type: 'options'; job: Job } | { type: 'details'; job: Job } | { type: 'formats' } | null;
const initialState: AppState = {
  jobs: [], history: [], running: false, total: 0, finished: 0,
  settings: { destination: null, quality: 90, maxWidth: null, maxHeight: null, background: '#ffffff', theme: 'system', combineImages: false, pageSize: 'original', audioBitrate: 192, videoQuality: '720p' },
};
const views = [
  { id: 'all', label: '전체 파일', Icon: Files },
  { id: 'image', label: '사진', Icon: Image },
  { id: 'document', label: '문서', Icon: FileText },
  { id: 'video', label: '동영상', Icon: Clapperboard },
  { id: 'pdf', label: 'PDF 크기', Icon: Scaling },
  { id: 'history', label: '변환 기록', Icon: History },
] as const;

function inView(job: Job, view: View) {
  if (view === 'all') return true;
  if (view === 'image') return job.category === 'image';
  if (view === 'pdf') return job.category === 'pdf';
  if (view === 'video') return job.category === 'video';
  if (view === 'document') return ['document', 'spreadsheet', 'presentation'].includes(job.category);
  return false;
}

export default function App() {
  const bridge: FormaBridge | undefined = window.forma;
  const [state, setState] = useState<AppState>(initialState);
  const [capabilities, setCapabilities] = useState<Capabilities>({ word: false, excel: false, powerpoint: false, version: '1.0.0' });
  const [view, setView] = useState<View>('all');
  const [dialog, setDialog] = useState<DialogState>(null);
  const [message, setMessage] = useState('');
  const [dragging, setDragging] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [ready, setReady] = useState(false);
  const dragDepth = useRef(0);
  const closeDialog = useCallback(() => setDialog(null), []);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [gallery, setGallery] = useState<Gallery | null>(null);
  const [bgChoice, setBgChoice] = useState<BgChoice | null>(() => { try { const raw = localStorage.getItem(BG_CHOICE_KEY); return raw ? JSON.parse(raw) as BgChoice : null; } catch { return null; } });
  const [photoLoaded, setPhotoLoaded] = useState(false);
  const [photoMessage, setPhotoMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const bgInput = useRef<HTMLInputElement>(null);
  const [update, setUpdate] = useState<UpdateState>({ status: 'idle' });
  const [updateBanner, setUpdateBanner] = useState(true);
  const updatePrev = useRef<UpdateState['status']>('idle');

  const action = useCallback((operation: () => Promise<unknown>) => {
    operation().catch(error => setMessage(displayError(error)));
  }, []);

  useEffect(() => {
    if (!bridge) { setMessage('앱에 연결하지 못했습니다. Forma를 닫고 다시 열어 주세요.'); return; }
    let active = true;
    const unsubscribe = bridge.subscribe(next => { if (active) setState(next); });
    bridge.getState().then(next => { if (active) { setState(next); setReady(true); } }).catch(error => { if (active) setMessage(displayError(error)); });
    bridge.getCapabilities().then(next => { if (active) setCapabilities(next); }).catch(() => {});
    return () => { active = false; unsubscribe(); };
  }, [bridge]);

  useEffect(() => {
    let url: string | null = null;
    loadBackground().then(blob => { if (blob) { url = URL.createObjectURL(blob); setPhotoUrl(url); } }).catch(() => {}).finally(() => setPhotoLoaded(true));
    return () => { if (url) URL.revokeObjectURL(url); };
  }, []);

  useEffect(() => {
    if (!bridge) return;
    bridge.listGallery().then(setGallery).catch(() => setGallery({ root: '', items: [] }));
  }, [bridge]);

  useEffect(() => {
    if (!bridge) return;
    let active = true;
    bridge.getUpdateState().then(next => { if (active) setUpdate(next); }).catch(() => {});
    const off = bridge.subscribeUpdate(next => { if (!active) return; setUpdate(next); if (next.status === 'downloaded') setUpdateBanner(true); });
    return () => { active = false; off(); };
  }, [bridge]);

  useEffect(() => {
    const previous = updatePrev.current;
    updatePrev.current = update.status;
    if (update.status === 'error') setMessage(update.message || '업데이트를 확인하지 못했습니다.');
    else if (previous === 'checking' && update.status === 'not-available') setMessage(`최신 버전 v${capabilities.version}을 쓰고 있어요.`);
  }, [update.status, update.message, capabilities.version]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => { document.documentElement.dataset.theme = state.settings.theme === 'system' ? media.matches ? 'dark' : 'light' : state.settings.theme; };
    apply(); media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [state.settings.theme]);

  useEffect(() => {
    const keyDown = (event: KeyboardEvent) => {
      if (!bridge || !(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() === 'o') {
        event.preventDefault();
        action(() => bridge.chooseFiles(view === 'pdf' ? 'pdf' : undefined));
      } else if (event.key === ',') { event.preventDefault(); setDialog({ type: 'settings' }); }
      else if (event.key === 'Enter' && !dialog && !state.running) {
        event.preventDefault();
        action(() => bridge.start(state.jobs.filter(job => job.status === 'pending' && inView(job, view)).map(job => job.id)));
      }
    };
    window.addEventListener('keydown', keyDown);
    return () => window.removeEventListener('keydown', keyDown);
  }, [bridge, action, dialog, state.running, state.jobs, view]);

  const pending = state.jobs.filter(job => job.status === 'pending');
  const completed = state.jobs.filter(job => job.status === 'completed');
  const failed = state.jobs.filter(job => job.status === 'failed' || job.status === 'cancelled');
  const visiblePending = view === 'history' ? pending : pending.filter(job => inView(job, view));
  const pdfPhotos = visiblePending.filter(job => job.category === 'image' && job.format === 'pdf');
  const visibleJobs = view === 'history' ? state.history : state.jobs.filter(job => inView(job, view));
  const availableFormats = useMemo(() => [...new Set(visiblePending.flatMap(job => job.availableFormats))].sort((a, b) => {
    const priority = ['pdf', 'mp3', 'mp4', 'jpg', 'png', 'webp', 'avif', 'tiff', 'docx', 'hwpx', 'txt', 'md', 'html', 'xlsx', 'csv', 'pptx'];
    return priority.indexOf(a) - priority.indexOf(b);
  }), [state.jobs, view]);
  const allSize = visiblePending.reduce((total, job) => total + job.size, 0);
  const title = view === 'history' ? '변환 기록' : view === 'image' ? '사진 변환' : view === 'document' ? '문서 변환' : view === 'video' ? '동영상 변환' : view === 'pdf' ? 'PDF 크기 변경' : '파일 변환';
  const subtitle = view === 'history' ? '이 컴퓨터에서 변환한 파일을 다시 찾아보세요.' : view === 'video' ? 'MP4에서 소리를 추출하거나 YouTube 영상을 MP4 또는 MP3로 저장하세요.' : view === 'pdf' ? 'A4 PDF를 B4·A3 등으로 바꿔 보세요.' : '원하는 형식으로, 이 컴퓨터에서.';
  const isHistory = view === 'history';

  function chooseBackground(next: BgChoice) {
    setBgChoice(next);
    try { localStorage.setItem(BG_CHOICE_KEY, JSON.stringify(next)); } catch {}
    if (next.kind === 'sky') setPhotoMessage({ text: '기본 하늘로 바꿨습니다.' });
    else if (next.kind === 'gallery') {
      const item = gallery?.items.find(entry => entry.id === next.id);
      if (item) setPhotoMessage({ text: coverScale(item.width, item.height) > 1.1 ? `${item.name} — 원본(${item.width}×${item.height})이 이 화면보다 작아 약간 부드럽게 보일 수 있어요.` : `${item.name} — 원본 화질 그대로 적용했습니다.` });
    }
  }

  async function applyBackgroundFile(file: File) {
    try {
      const result = await cropBackground(file);
      await storeBackground(result.blob);
      setPhotoUrl(previous => { if (previous) URL.revokeObjectURL(previous); return URL.createObjectURL(result.blob); });
      chooseBackground({ kind: 'custom' });
      setPhotoMessage({ text: result.lowRes
        ? `배경 사진을 적용했습니다. 올린 사진(${result.width}×${result.height})이 화면보다 작아 조금 흐려 보일 수 있어요. 원본 고화질 파일을 올려보세요.`
        : result.original ? '배경 사진을 원본 화질 그대로 적용했습니다.' : '배경 사진을 고화질로 적용했습니다.' });
    } catch (error) { setPhotoMessage({ text: displayError(error), error: true }); }
  }

  function checkUpdate() { if (bridge) action(() => bridge.checkForUpdate()); }
  function installUpdate() { if (bridge) action(() => bridge.installUpdate()); }
  function onUpdateClick() { if (update.status === 'downloaded') installUpdate(); else checkUpdate(); }

  function onBackgroundPicked(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void applyBackgroundFile(file);
  }

  function applyFormat(format: string) {
    if (!bridge || !format) return;
    const eligible = visiblePending.filter(job => job.availableFormats.includes(format));
    action(async () => { await Promise.all(eligible.map(job => bridge.updateJob({ id: job.id, format }))); setMessage(`${eligible.length}개 파일의 출력 형식을 ${displayFormat(format)}로 바꿨습니다.`); });
  }

  function applyPageSize(value: string) {
    if (!bridge || !value) return;
    const eligible = visiblePending.filter(job => job.category === 'pdf' && job.format === 'pdf');
    if (!eligible.length) { setMessage('용지 크기를 바꿀 PDF가 없습니다. PDF를 추가하고 출력 형식을 PDF로 선택해 주세요.'); return; }
    const option = pageSizeOptions.find(entry => entry.value === value);
    action(async () => {
      await Promise.all(eligible.map(job => bridge.updateJob({ id: job.id, options: { pageSize: value as PageSize } })));
      setMessage(`${eligible.length}개 PDF의 용지 크기를 ${option?.label ?? value}로 바꿨습니다.`);
    });
  }

  function addFiles() {
    if (!bridge) return;
    if (view === 'history') setView('all');
    action(() => bridge.chooseFiles(view === 'pdf' ? 'pdf' : undefined));
  }

  function addYoutube(event: FormEvent) {
    event.preventDefault();
    const value = youtubeUrl.trim();
    if (!bridge || !value) return;
    action(async () => { await bridge.addYoutube(value); setYoutubeUrl(''); });
  }

  if (!bridge) return <div className="connection-error"><FormaMark /><h1>Forma를 다시 열어 주세요</h1><p>{message || '앱에 연결하지 못했습니다.'}</p></div>;

  const updateBusy = update.status === 'checking' || update.status === 'downloading' || update.status === 'available';
  const updateLabel = update.status === 'checking' ? '업데이트 확인 중…' : (update.status === 'downloading' || update.status === 'available') ? `v${update.version ?? ''} 내려받는 중` : update.status === 'downloaded' ? `v${update.version ?? ''} 설치 대기` : '업데이트 확인';
  const updateTail = update.status === 'downloading' ? `${update.percent ?? 0}%` : update.status === 'downloaded' ? '재시작' : `v${capabilities.version}`;

  // Default: a saved choice → else the first gallery picture (성률) → else an uploaded photo → else the sky.
  const effectiveBg: BgChoice = bgChoice && (bgChoice.kind !== 'gallery' || !gallery || gallery.items.some(item => item.id === bgChoice.id)) && (bgChoice.kind !== 'custom' || photoUrl || !photoLoaded)
    ? bgChoice
    : gallery?.items[0] ? { kind: 'gallery', id: gallery.items[0].id } : photoUrl && gallery ? { kind: 'custom' } : { kind: 'sky' };
  const galleryItem = effectiveBg.kind === 'gallery' ? gallery?.items.find(item => item.id === effectiveBg.id) : undefined;
  const bgUrl = effectiveBg.kind === 'custom' ? photoUrl : galleryItem?.url ?? null;
  const bgStyle = bgUrl ? { backgroundImage: `url("${bgUrl}")`, backgroundPosition: galleryItem?.focus ?? 'center center' } : undefined;

  return <div className={`app-shell ${dragging ? 'is-dragging' : ''}`}
    onDragEnter={event => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); dragDepth.current++; setDragging(true); } }}
    onDragLeave={event => { event.preventDefault(); dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDragging(false); }}
    onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; }}
    onDrop={event => { event.preventDefault(); dragDepth.current = 0; setDragging(false); const dropped = bridge.droppedPaths(Array.from(event.dataTransfer.files)); const paths = view === 'pdf' ? dropped.filter(file => file.toLowerCase().endsWith('.pdf')) : dropped; if (paths.length) { if (view === 'history') setView('all'); action(() => bridge.addPaths(paths, view === 'pdf' ? 'pdf' : undefined)); } else setMessage(view === 'pdf' ? 'PDF 파일만 추가할 수 있습니다.' : '탐색기에서 파일을 끌어놓거나 ‘파일 추가’를 눌러 주세요.'); }}>
    <div className={`sky ${bgUrl ? 'has-photo' : ''}`} aria-hidden="true" style={bgStyle} />
    <div className="grain" aria-hidden="true" />
    <div className="titlebar"><div className="titlebar-name"><img className="titlebar-wing" src={wingSolidWhite} alt="" aria-hidden="true" />Forma{previewMode && ' · 화면 미리보기'}</div><div className="window-controls"><button aria-label="창 최소화" title="최소화" onClick={() => bridge.minimize()}><Minus size={14} /></button><button aria-label="창 최대화 또는 복원" title="최대화 또는 복원" onClick={() => bridge.maximize()}><Square size={11} /></button><button className="window-close" aria-label="창 닫기" title="닫기" onClick={() => bridge.close()}><X size={16} /></button></div></div>

    <aside className="sidebar">
      <div className="brand"><FormaMark /><div><span className="brand-name">Forma</span><span className="brand-caption">// Local Converter</span></div></div>
      <span className="nav-label">보관함</span>
      <nav aria-label="파일 유형">{views.map(({ id, label, Icon }) => {
        const count = id === 'history' ? state.history.length : state.jobs.filter(job => inView(job, id)).length;
        return <button key={id} className={`nav-item ${view === id ? 'active' : ''}`} aria-current={view === id ? 'page' : undefined} onClick={() => setView(id)}><Icon size={18} strokeWidth={1.7} /><span>{label}</span>{count > 0 && <span className="nav-count">{new Intl.NumberFormat('ko-KR').format(count)}</span>}</button>;
      })}</nav>
      <div className="sidebar-bottom"><div className="local-note"><div className="local-note-icon"><ShieldCheck size={20} strokeWidth={1.6} /></div><div><strong>파일은 여기, 그대로.</strong><span>외부 업로드 없이 변환해요.</span></div></div><button className="sidebar-tool bg-tool" title="배경 그림을 고르거나 내 사진을 올립니다" onClick={() => setDialog({ type: 'background' })}><Image size={17} strokeWidth={1.7} /><span>배경</span><span className="sidebar-version">{effectiveBg.kind === 'gallery' ? (galleryItem?.artist ?? '그림') : effectiveBg.kind === 'custom' ? '내 사진' : '하늘'}</span></button><input ref={bgInput} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" aria-label="배경 사진 선택" tabIndex={-1} onChange={onBackgroundPicked} />{photoMessage && <p className={`side-msg ${photoMessage.error ? 'is-error' : ''}`} role="status">{photoMessage.text}</p>}<div className="sidebar-divider" /><button className="sidebar-tool" onClick={() => setDialog({ type: 'settings' })}><Settings2 size={17} strokeWidth={1.7} /><span>설정</span><kbd>Ctrl ,</kbd></button><button className={`sidebar-tool update-tool ${update.status === 'downloaded' ? 'is-ready' : ''}`} title={update.status === 'error' && update.message ? update.message : '새 버전을 확인하고 설치합니다'} onClick={onUpdateClick} disabled={updateBusy}><ArrowDownToLine size={16} strokeWidth={1.7} /><span>{updateLabel}</span><span className="sidebar-version">{updateTail}</span></button><button className="sidebar-tool support-tool" onClick={() => setDialog({ type: 'formats' })}><Info size={16} strokeWidth={1.7} /><span>지원 형식</span><span className="sidebar-version">v{capabilities.version}</span></button></div>
    </aside>

    <main className="main-area">
      <header className="page-header"><button className="button primary add-button" title="파일 추가 (Ctrl+O)" onClick={addFiles}><Plus size={15} strokeWidth={2} /><span>파일 추가</span></button></header>
      <div className={`workspace ${view === 'video' ? 'is-video' : ''}`}>
        {view === 'video' && <form className="youtube-form" onSubmit={addYoutube}>
          <label className="youtube-input"><Link2 size={15} /><input aria-label="YouTube 영상 링크" type="text" inputMode="url" placeholder="YouTube 영상 링크를 붙여넣으세요 (youtube.com/watch?v=…)" value={youtubeUrl} onChange={event => setYoutubeUrl(event.target.value)} autoComplete="off" spellCheck={false} /></label>
          <button className="button secondary" type="submit" disabled={!youtubeUrl.trim()}><Plus size={15} />링크 추가</button>
        </form>}
        {visibleJobs.length === 0 ? <div className="empty-workspace">
          {isHistory ? <div className="history-empty"><img className="drop-logo" src={wing} alt="" aria-hidden="true" draggable={false} /><h2>아직 변환 기록이 없어요</h2><button className="button secondary" onClick={() => setView('all')}>파일 변환으로 이동<ArrowRight size={14} /></button></div> : <>
            <button className="drop-zone" onClick={addFiles} aria-label="파일을 선택하거나 여기에 끌어놓으세요">
              <img className="drop-logo" src={wing} alt="" aria-hidden="true" draggable={false} /><span className="drop-wordmark" aria-hidden="true">Forma</span><span className="drop-button"><Plus size={15} />{view === 'pdf' ? 'PDF 선택' : '파일 선택'}</span><span className="drop-shortcut"><kbd>Ctrl</kbd><span>+</span><kbd>O</kbd></span>
            </button>
            {view === 'pdf' ? <div className="empty-formats"><span><Scaling size={15} />A4 · B4 · A3 · Letter</span><span className="formats-divider" /><span><FileText size={15} />PDF 페이지 크기 변경</span></div> : view === 'video' ? <div className="empty-formats"><span><Music size={15} />MP4 → MP3</span><span className="formats-divider" /><span><Link2 size={15} />YouTube → MP4 · MP3</span></div> : <div className="empty-formats"><span><Image size={15} />JPG · PNG · HEIC · WEBP</span><span className="formats-divider" /><span><FileText size={15} />PDF · HWP · HWPX · Office</span></div>}
          </>}
        </div> : <div className="populated-workspace">
          <div className="list-toolbar"><div className="list-title"><span>{isHistory ? '최근 변환' : '변환할 파일'}</span><span className="count-badge">{visibleJobs.length}</span></div><div className="list-tools">
            {!isHistory && view === 'pdf' && visiblePending.some(job => job.category === 'pdf' && job.format === 'pdf') && <div className="select-wrap batch-select"><select aria-label="PDF 용지 크기 한 번에 바꾸기" value="" onChange={event => applyPageSize(event.target.value)}><option value="">용지 크기</option>{pageSizeOptions.map(option => <option value={option.value} key={option.value}>{option.label}</option>)}</select></div>}
            {!isHistory && visiblePending.length > 0 && <div className="select-wrap batch-select"><select aria-label="출력 형식 한 번에 바꾸기" value="" onChange={event => applyFormat(event.target.value)}><option value="">한 번에 바꾸기</option>{availableFormats.map(format => <option value={format} key={format}>{displayFormat(format)}</option>)}</select></div>}
            {!isHistory && failed.length > 0 && <button className="text-button" onClick={() => action(() => bridge.retryFailed())}><RotateCcw size={14} />다시 시도</button>}
            {!isHistory && completed.length > 0 && <button className="text-button clear-button" onClick={() => action(() => bridge.clearCompleted())}><CheckCheck size={15} />완료 정리</button>}
            {isHistory && <button className="text-button" onClick={() => action(() => bridge.clearHistory())}><Trash2 size={14} />기록 지우기</button>}
          </div></div>
          <div className="job-list" role="list" aria-label={isHistory ? '변환 기록 목록' : '변환 파일 목록'}>{visibleJobs.map(job => <JobRow key={job.id} job={job} history={isHistory} bridge={bridge} onOptions={job => setDialog({ type: 'options', job })} onDetails={job => setDialog({ type: 'details', job })} onAction={action} />)}</div>
          {!isHistory && <button className="mini-drop" onClick={addFiles}><Plus size={15} /><span>{view === 'pdf' ? 'PDF 추가' : '파일 추가'}</span></button>}
          {isHistory && <p className="history-note">기록을 지워도 원본과 변환된 파일은 그대로 남아 있습니다.</p>}
        </div>}
      </div>

      <footer className="conversion-footer">
        <div className="destination-row"><button className="destination-button" onClick={() => action(() => bridge.chooseFolder())} title={state.settings.destination || (view === 'video' ? '원본 옆 · YouTube는 내려받기 폴더의 Forma' : '원본 옆의 변환된 파일 폴더')}><FolderOpen size={16} strokeWidth={1.7} /><span className="destination-label">저장 위치</span><span className="destination-path">{state.settings.destination || (view === 'video' ? '원본 옆 · YouTube는 내려받기 폴더의 Forma' : '원본 옆의 ‘변환된 파일’ 폴더')}</span><span className="destination-change">변경</span></button><span className="offline-indicator"><span />내 컴퓨터에서만</span></div>
        <div className="conversion-action-row"><div className="conversion-summary" aria-live="polite">
          {state.running ? <><div className="summary-title"><LoaderCircle size={15} className="spin" />파일을 변환하고 있어요<span className="summary-count">{state.finished} / {state.total}</span></div><div className="overall-progress" role="progressbar" aria-label="전체 변환 진행" aria-valuenow={state.finished} aria-valuemin={0} aria-valuemax={state.total || 1}><span style={{ width: `${state.total ? state.finished / state.total * 100 : 0}%` }} /></div></> : visiblePending.length > 0 ? <><div className="summary-title">{visiblePending.length}개 파일 준비됨<span className="summary-size">{formatBytes(allSize)}</span></div>{pdfPhotos.length >= 2 && <label className="combine-checkbox"><input type="checkbox" checked={state.settings.combineImages} onChange={event => action(() => bridge.saveSettings({ combineImages: event.target.checked }))} /><span>사진을 PDF 하나로 합치기</span></label>}</> : completed.length > 0 ? <div className="summary-title summary-success"><Check size={15} />{completed.length}개 파일 변환 완료</div> : <div className="summary-title"><img className="foot-logo" src={wingSolidWhite} alt="" aria-hidden="true" draggable={false} />Forma<span className="summary-size">v{capabilities.version}</span></div>}
        </div><div className="convert-actions">{state.running ? <button className="button secondary cancel-all" onClick={() => action(() => bridge.cancel())}>전체 취소</button> : <button className="button primary convert-button" disabled={!ready || !visiblePending.length} onClick={() => action(() => bridge.start(visiblePending.map(job => job.id)))}><span>변환 시작</span>{visiblePending.length > 0 ? <span className="button-count">{visiblePending.length}</span> : <ArrowRight size={16} />}</button>}</div></div>
      </footer>
    </main>

    {dragging && <div className="drag-overlay"><div><ArrowDownToLine size={34} strokeWidth={1.4} /><h2>{view === 'pdf' ? '여기에 PDF를 놓으세요' : view === 'video' ? '여기에 MP4를 놓으세요' : '여기에 파일을 놓으세요'}</h2></div></div>}
    {update.status === 'downloaded' && updateBanner && <div className="update-banner" role="status"><ArrowDownToLine size={17} /><p><strong>새 버전 v{update.version} 준비됨</strong><span>지금 재시작하면 설치합니다. 나중에 하면 앱을 끌 때 설치돼요.</span></p><button className="button primary update-install" onClick={installUpdate}>지금 재시작</button><button className="text-button update-later" onClick={() => setUpdateBanner(false)}>나중에</button></div>}
    {message && <div className="notification" role="status"><Info size={17} /><p>{message}</p><button className="icon-button" aria-label="알림 닫기" onClick={() => setMessage('')}><X size={16} /></button></div>}
    {dialog?.type === 'background' && <BackgroundDialog gallery={gallery} choice={effectiveBg} customUrl={photoUrl} onPick={chooseBackground} onUpload={() => bgInput.current?.click()} onOpenFolder={() => action(() => bridge.openGalleryFolder())} onRefresh={() => action(async () => setGallery(await bridge.listGallery(true)))} onClose={closeDialog} />}
    {dialog?.type === 'options' && <OptionsDialog job={dialog.job} settings={state.settings} onClose={closeDialog} onSave={options => bridge.updateJob({ id: dialog.job.id, options })} />}
    {dialog?.type === 'settings' && <SettingsDialog settings={state.settings} capabilities={capabilities} update={update} onCheckUpdate={checkUpdate} onInstallUpdate={installUpdate} onClose={closeDialog} onSave={settings => bridge.saveSettings(settings)} onChooseFolder={() => action(() => bridge.chooseFolder())} />}
    {dialog?.type === 'details' && <Modal title={dialog.job.status === 'failed' ? '변환하지 못했어요' : '변환 안내'} description={dialog.job.name} onClose={closeDialog}><div className="modal-body details-body">{dialog.job.error && <div className="error-details"><CircleAlert size={19} /><p>{dialog.job.error}</p></div>}{dialog.job.warnings.map((warning, index) => <div className="inline-note" key={index}><Info size={17} /><p>{warning}</p></div>)}{dialog.job.outputs.length > 0 && <div className="output-paths"><span className="field-label">저장된 파일</span>{dialog.job.outputs.map(path => <p title={path} key={path}>{path}</p>)}</div>}<p className="field-help">원본 파일은 변경되지 않았습니다.</p></div><div className="modal-footer">{dialog.job.status === 'completed' && <button className="button secondary" onClick={() => action(() => bridge.showInFolder(dialog.job.id))}><FolderOpen size={15} />폴더 열기</button>}<button className="button primary" onClick={closeDialog}>확인</button></div></Modal>}
    {dialog?.type === 'formats' && <Modal title="어떤 파일을 변환할 수 있나요?" description="파일을 추가하면 가능한 출력 형식만 보여 드립니다." onClose={closeDialog} wide><div className="modal-body formats-body"><div className="format-family"><div className="family-heading"><Image size={19} /><h3>사진</h3></div><p>JPG · PNG · WEBP · AVIF · TIFF · HEIC/HEIF · BMP · GIF · SVG</p><span>사진 크기와 품질 조절, 사진을 PDF로 저장</span></div><div className="format-family"><div className="family-heading"><FileText size={19} /><h3>문서</h3></div><p>HWP · HWPX · DOC · DOCX · RTF · ODT · TXT</p><span>한글 문서와 워드 문서 변환, PDF·문서를 Markdown으로 정리</span></div><div className="format-family"><div className="family-heading"><Scaling size={19} /><h3>PDF</h3></div><p>PDF · A4 · A3 · B4 · B5 · Letter · Legal</p><span>PDF 페이지 크기 변경, 페이지별 사진·텍스트 추출</span></div><div className="format-family"><div className="family-heading"><Files size={19} /><h3>Office</h3></div><p>XLS · XLSX · CSV · PPT · PPTX</p><span>문서의 인쇄 설정을 따라 PDF로 변환</span></div><div className="format-family"><div className="family-heading"><Clapperboard size={19} /><h3>동영상 · YouTube</h3></div><p>MP4 → MP3 · YouTube 링크 → MP4 또는 MP3</p><span>MP3 음질 128·192·320 kbps, YouTube 화질 360p·480p·720p·1080p·최고 화질을 고를 수 있습니다</span></div><div className="inline-note"><ShieldCheck size={18} /><p>모든 변환은 이 컴퓨터에서 처리합니다. Office 문서와 PDF → DOCX 변환에는 설치된 Microsoft Office가 필요합니다. YouTube 영상은 인터넷으로 직접 내려받으며, 처음 사용할 때 필요한 도구를 자동으로 준비합니다.</p></div><p className="field-help">HWP 출력은 HWPX 형식으로 제공합니다. PDF로 저장할 때 A3·A4·B4·Letter 등 용지 크기를 고를 수 있습니다. 암호화·배포용 제한 문서와 스캔 PDF의 OCR은 지원하지 않습니다.</p></div><div className="modal-footer"><button className="button primary" onClick={closeDialog}>확인</button></div></Modal>}
  </div>;
}
