import { Check, FolderOpen, ImagePlus, RefreshCw, Sun } from 'lucide-react';
import Modal from './Modal';
import type { Gallery } from '../types';

export type BgChoice = { kind: 'gallery'; id: string } | { kind: 'custom' } | { kind: 'sky' };

export default function BackgroundDialog({ gallery, choice, customUrl, onPick, onUpload, onOpenFolder, onRefresh, onClose }: {
  gallery: Gallery | null;
  choice: BgChoice;
  customUrl: string | null;
  onPick(choice: BgChoice): void;
  onUpload(): void;
  onOpenFolder(): void;
  onRefresh(): void;
  onClose(): void;
}) {
  const items = gallery?.items ?? [];
  const artists = [...new Set(items.filter(item => !item.scene).map(item => item.artist))];
  const selected = (next: BgChoice) => next.kind === choice.kind && (next.kind !== 'gallery' || (choice.kind === 'gallery' && choice.id === next.id));

  return <Modal title="배경 고르기" description="원본 화질 그대로 화면에 맞춰 보여 줍니다." onClose={onClose} wide>
    <div className="modal-body bg-body">
      <div className="bg-grid">
        <button type="button" className={`bg-tile bg-upload ${selected({ kind: 'custom' }) ? 'is-selected' : ''}`} onClick={() => customUrl ? onPick({ kind: 'custom' }) : onUpload()}>
          {customUrl ? <img src={customUrl} alt="" draggable={false} /> : <span className="bg-tile-icon"><ImagePlus size={22} strokeWidth={1.6} /></span>}
          <span className="bg-tile-name">{customUrl ? '내 사진' : '내 사진 올리기'}</span>
          {selected({ kind: 'custom' }) && <span className="bg-check"><Check size={13} strokeWidth={2.6} /></span>}
        </button>
        <button type="button" className={`bg-tile bg-sky ${selected({ kind: 'sky' }) ? 'is-selected' : ''}`} onClick={() => onPick({ kind: 'sky' })}>
          <span className="bg-tile-icon"><Sun size={22} strokeWidth={1.6} /></span>
          <span className="bg-tile-name">기본 하늘</span>
          {selected({ kind: 'sky' }) && <span className="bg-check"><Check size={13} strokeWidth={2.6} /></span>}
        </button>
        {items.map(item => {
          const next: BgChoice = { kind: 'gallery', id: item.id };
          return <button type="button" key={item.id} className={`bg-tile ${selected(next) ? 'is-selected' : ''}`} title={`${item.artist} — ${item.name} (${item.width}×${item.height})`} onClick={() => onPick(next)}>
            <img src={item.thumb} alt="" loading="lazy" draggable={false} />
            <span className="bg-tile-name">{item.name}</span>
            <span className="bg-tile-meta">{item.width}×{item.height}</span>
            {selected(next) && <span className="bg-check"><Check size={13} strokeWidth={2.6} /></span>}
          </button>;
        })}
      </div>
      {customUrl && <button type="button" className="text-button bg-reupload" onClick={onUpload}><ImagePlus size={14} />다른 사진 올리기</button>}
      {items.length === 0 && <p className="field-help">{gallery ? `‘${gallery.root}’ 폴더에 작가별 폴더를 만들고 그림을 넣으면 여기에 나타납니다.` : '그림 목록을 불러오는 중…'}</p>}
      {artists.length > 0 && <p className="field-help">‘{gallery?.root}’ 폴더의 그림을 원본 그대로 보여 줍니다. 새 그림은 작가 이름 폴더를 만들어 넣으면 됩니다.</p>}
    </div>
    <div className="modal-footer">
      {artists.length > 0 && <span className="bg-credit">작품 © {artists.join(', ')} · 개인 배경용 사본, 재배포 금지</span>}
      <button type="button" className="button secondary" onClick={onOpenFolder}><FolderOpen size={15} />폴더 열기</button>
      <button type="button" className="button secondary" onClick={onRefresh}><RefreshCw size={15} />새로고침</button>
      <button type="button" className="button primary" onClick={onClose}>완료</button>
    </div>
  </Modal>;
}
