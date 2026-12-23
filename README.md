# Forma

사진과 문서, 동영상을 이 컴퓨터에서 변환하는 Windows 앱입니다.
파일을 외부 변환 서버에 올리지 않습니다. 계정과 API 키가 필요하지 않습니다.
MP4에서 소리를 추출하거나 공개 YouTube 영상을 MP4 또는 MP3로 저장할 수 있습니다.

> A local Windows file converter for photos, documents, video, HWP/HWPX, Office, PDF and Markdown, plus YouTube video downloads.

![Forma 화면](docs/screenshot.png)

## 시작하기

- 설치: [GitHub Releases](https://github.com/SbEnChOi/forma-converter/releases/latest)에서 `Forma-<버전>-Setup.exe`를 받아 실행합니다. 1.6.0부터는 앱 안에서 바로 업데이트됩니다. 설치 과정에서 바탕 화면 바로가기를 만들 수 있습니다.
- 직접 빌드: 아래 **개발과 검사**의 `npm run package`를 실행하면 `release/Forma-1.8.0-Setup.exe`와 `release/win-unpacked/Forma.exe`가 만들어집니다.
- Windows 10/11, 64비트 환경을 지원합니다.
- 사진, PDF 사진·텍스트 추출, 한글 문서, MP4 → MP3 변환은 앱에 포함된 도구로 작동합니다.
- YouTube 영상 받기는 인터넷 연결이 필요합니다. 처음 사용할 때 필요한 도구(yt-dlp)를 공식 GitHub 릴리스에서 자동으로 내려받아 확인한 뒤 사용합니다.
- DOC·DOCX·RTF·ODT·TXT의 Office 변환과 PDF→DOCX는 설치된 Microsoft Word를 사용합니다. DOCX·TXT→MD와 DOCX→HWPX, HWP·HWPX·PDF→MD는 Word 없이도 작동합니다.
- 엑셀 문서는 Microsoft Excel, 프레젠테이션 문서는 Microsoft PowerPoint가 필요합니다. 앱이 설치 여부를 확인해 가능한 출력만 표시합니다.

## 사용법

1. 파일을 끌어놓거나 **파일 추가**를 누릅니다. 여러 파일을 함께 추가할 수 있습니다.
2. 각 파일 오른쪽에서 출력 형식을 고릅니다. **한 번에 바꾸기**로 같은 형식을 일괄 적용할 수도 있습니다.
3. 파일 오른쪽의 설정 버튼에서 사진 품질·크기·배경색, PDF 페이지 범위 또는 **PDF 용지 크기(A3·A4·B4 등)**를 바꿉니다.
4. 아래의 **저장 위치**를 확인하고 **변환 시작**을 누릅니다.
5. 완료한 파일의 **열기** 또는 폴더 아이콘으로 결과를 확인합니다.

기본 저장 위치는 각 원본 옆의 `변환된 파일` 폴더입니다.
원본과 기존 결과를 덮어쓰지 않습니다. 같은 이름이 있으면 `(2)`, `(3)`을 붙입니다.
여러 페이지를 사진으로 내보내면 결과를 별도 폴더에 저장합니다.

사진 두 장 이상을 PDF로 고르면 **사진을 PDF 하나로 합치기** 옵션이 나타납니다.
목록 순서대로 사진 한 장을 PDF 한 페이지에 배치합니다.

**Ctrl+O**로 파일을 추가하고, **Ctrl+Enter**로 변환을 시작하며, **Ctrl+,**로 설정을 엽니다.
변환 기록은 이 컴퓨터에만 보관합니다. 기록을 지워도 실제 원본과 결과는 지워지지 않습니다.

## 앱 업데이트

Forma는 켤 때마다 GitHub Releases의 `latest.yml`을 확인해 새 버전이 있으면 조용히 내려받습니다.
준비가 끝나면 오른쪽 아래에 **새 버전 준비됨** 알림이 뜨고, **지금 재시작**을 누르면 설치 후 다시 열립니다.
사이드바 아래 **업데이트 확인**으로 직접 확인할 수 있고, **설정 → 앱 업데이트**에서도 상태를 보고 설치할 수 있습니다.
변환이 진행 중일 때는 설치하지 않고, 끝난 뒤 다시 시도하도록 안내합니다.
이 기능은 1.6.0부터 들어갔으므로 1.5.1 이하에서 올라오는 첫 업데이트만 설치본을 한 번 직접 받아 실행해야 합니다. 그다음부터는 앱 안에서 업데이트됩니다.

## 배경

사이드바의 **배경**을 누르면 그림을 고를 수 있습니다.

- **그림 모음**: `사진\Forma-배경\<작가 이름>` 폴더에 넣은 그림이 목록에 나타나고, 첫 그림이 기본 배경이 됩니다. 이 PC에는 성률 작가의 그림 22점이 들어 있습니다.
- **내 사진 올리기**: 직접 고른 사진을 배경으로 씁니다.
- **기본 하늘**: 사진 없이 하늘 그라데이션을 씁니다.

화질은 떨어지지 않습니다. 그림 모음의 그림과 올린 JPG·PNG·WebP·AVIF 사진은 자르거나 다시 압축하지 않고 원본 파일 그대로 화면에 맞춥니다(CSS `cover`). GIF·BMP이거나 60MB가 넘는 사진만 WebP(품질 0.97, 최대 8192px)로 한 번 변환합니다. 사진이 화면보다 작아 흐려 보일 수 있으면 안내 문구가 나옵니다.
선택 목록의 미리보기 그림만 작은 크기로 따로 만들어 둡니다.
그림은 앱에 포함되지 않으며 다른 사람에게 배포되지 않습니다. 작가 그림은 개인 배경용으로만 쓰세요.

## PDF 크기 변경

![PDF 크기 탭](docs/pdf-size.png)

A4 PDF를 B4·A3 등으로 바꿀 때는 사이드바의 **PDF 크기** 탭을 사용합니다.

1. **PDF 크기** 탭에서 PDF를 추가합니다. 출력 형식은 자동으로 `PDF`가 됩니다.
2. 목록 위의 **용지 크기**에서 `A4`, `A3`, `B4`, `B5`, `A5`, `Letter`, `Legal` 중 하나를 고릅니다. 파일별 설정에서도 바꿀 수 있습니다.
3. **변환 시작**을 누릅니다.

파일별 설정에서는 아래처럼 용지 크기를 지정합니다.

![PDF 용지 크기 설정](docs/page-size.png)

원본 PDF는 수정하지 않고 새 PDF를 만듭니다. 페이지 수와 방향을 유지하며 내용의 비율을 지켜 선택한 용지에 맞춥니다.
이 과정에서 PDF 링크·주석은 결과에서 빠질 수 있고, 스캔 PDF의 OCR은 지원하지 않습니다.

## 동영상과 YouTube

![동영상 탭](docs/video.png)

사이드바의 **동영상** 탭에서 파일이나 링크를 추가합니다.

1. **MP4 → MP3**: MP4 파일을 끌어놓거나 추가하고, 파일 오른쪽 설정에서 음질을 고릅니다. 소리만 꺼내 MP3로 저장하며 영상은 결과에 포함되지 않습니다.
2. **YouTube → MP4**: 공개 영상 링크(`youtube.com/watch?v=…`, `youtu.be/…`, Shorts)를 붙여넣고 **링크 추가**를 누릅니다. 기본 출력은 `MP4`입니다. 설정에서 화질을 고릅니다.
3. **YouTube → MP3**: 링크를 추가한 뒤 해당 행의 **출력 형식**을 `MP3`로 바꿉니다. **변환 설정**에서 음질을 고르고 **변환 시작**을 누르면 영상 제목으로 MP3만 저장합니다. MP4를 따로 저장할 필요가 없습니다.

음질은 `128 kbps`(가벼운 파일), `192 kbps`(균형, 기본값), `320 kbps`(최고 음질) 중에서 고릅니다.
화질은 `360p`, `480p`, `720p`(기본값), `1080p`, `최고 화질` 중에서 고릅니다.
YouTube를 MP4로 저장할 때는 고른 화질보다 높지 않은 영상 중 H.264·AAC를 우선으로 받고, 그런 영상이 없으면 가능한 다른 형식을 MP4로 담습니다.
완료되면 영상 제목이 파일 이름이 됩니다.

YouTube 결과는 저장 위치를 따로 고르지 않으면 `내려받기\Forma` 폴더에 저장하고, MP4 → MP3 결과는 원본 옆의 `변환된 파일` 폴더에 저장합니다.
YouTube 영상 받기는 인터넷 연결이 필요합니다. 처음 한 번은 yt-dlp 도구를 내려받느라 시간이 조금 더 걸립니다.
로그인 없이 재생되는 공개 영상만 지원합니다. 저장 권한이 있는 영상에만 사용하세요.

## 지원 형식

| 입력 | 출력 |
| --- | --- |
| JPG/JPEG, PNG, WEBP, AVIF, TIFF, BMP, GIF, SVG, HEIC/HEIF | JPG, PNG, WEBP, AVIF, TIFF, PDF |
| HWP 5.x | PDF, DOCX, HWPX, TXT, MD |
| HWPX | PDF, DOCX, TXT, MD |
| DOC, RTF, ODT, TXT | PDF, DOCX, TXT, HTML, MD — 원본과 같은 출력 제외 |
| DOCX | PDF, HWPX, TXT, HTML, MD |
| XLS, XLSX, CSV | PDF, XLSX, CSV — 원본과 같은 출력 제외 |
| PPT, PPTX | PDF, PPTX, 페이지별 PNG/JPG — 원본과 같은 출력 제외 |
| PDF | PDF(용지 크기 변경), 페이지별 PNG/JPG, TXT, DOCX, MD |
| MP4 | MP3 — 128·192·320 kbps |
| 공개 YouTube 영상 링크 | MP4 — 360p·480p·720p·1080p·최고 화질 / MP3 — 128·192·320 kbps |

암호가 걸린 문서와 배포용 제한 파일은 지원하지 않습니다.
스캔한 PDF의 문자 인식(OCR)은 포함하지 않습니다. 스캔 PDF도 사진으로 추출할 수 있습니다.
움직이는 GIF와 여러 페이지 TIFF·HEIC는 첫 번째 이미지를 변환합니다.
사진의 방향 정보를 반영하고, 크기 변경은 비율을 유지하며 원본보다 확대하지 않습니다.

한글과 Word의 글꼴·쪽 나눔은 다를 수 있습니다. 복잡한 표·도형·수식은 결과를 열어 확인해 주세요.
DOCX→HWPX는 문단·표·그림을 기준으로 변환하며, 세부 서식과 복잡한 배치는 달라질 수 있습니다.
구형 바이너리 HWP로 새로 저장하는 기능은 포함하지 않습니다. 한글용 출력은 HWPX를 사용합니다.
PDF→DOCX의 편집 가능 여부와 배치는 원본 PDF의 구조에 따라 달라집니다.
MD는 제목·굵게/기울임·목록·링크·표를 Markdown 문법으로 옮깁니다. 그림은 `.md` 옆에 `image-1.png`처럼 저장하고 본문에서 연결합니다. PDF→MD는 제목·목록 구조 정보가 없어 글자만 옮기며, 스캔 PDF의 OCR은 지원하지 않습니다.
PDF로 저장할 때 A3·A4·A5·B4·B5·Letter·Legal 중에서 용지를 고를 수 있습니다. 원본 페이지 방향을 유지하고 내용의 비율을 지킨 채 선택한 용지에 맞추며, 이 과정에서 PDF 링크·주석은 결과에서 빠질 수 있습니다.
PDF→PDF는 페이지 수와 검색 가능한 글자를 유지하면서 용지만 바꿉니다. 원본 파일은 변경되지 않습니다.

한 번에 500개까지 파일을 추가할 수 있습니다. 사진 입력은 파일당 512MB, 동영상은 2GB, 문서는 256MB까지 처리합니다.
Office 작업이 2분 안에 끝나지 않으면 해당 파일만 중단하고 원인을 안내합니다.

## 개발과 검사

Node.js 22.13 이상이 필요합니다. 아래 작업은 `forma-converter` 폴더에서 실행합니다.
`npm ci`를 처음 실행하면 `ffmpeg-static`이 MP4 → MP3 변환에 쓰는 FFmpeg 실행 파일을 함께 내려받습니다.

```powershell
npm ci
npx install-electron --no
npm run dev
```

```powershell
npm test
npm run typecheck
npm run build
npm run test:app
node scripts/check-office.mjs
npm run package
```

`test:app`은 별도의 시험 프로필에서 실제 Windows 앱을 열어 검사합니다.
Office 검사는 원본 사본을 사용하며, 앱이 연 문서와 자신이 만든 Office 인스턴스만 정리합니다.
시험 결과와 화면은 `output`에 저장합니다. 배포 앱에는 시험용 데이터가 포함되지 않습니다.
실제 YouTube 내려받기 검사는 `FORMA_YTDLP`에 yt-dlp 실행 파일 경로를, `FORMA_YTDLP_TEST_URL`에 YouTube 주소를 지정하면 함께 실행하고, 지정하지 않으면 건너뜁니다.

HWP·HWPX에는 `@rhwp/core`와 vendored HanDoc 코드를 사용합니다.
HanDoc에는 이미지 참조와 색상 해석을 보완한 작은 수정이 있습니다. 원본 버전은 `vendor/handoc/UPSTREAM_COMMIT`에 기록했습니다.
MP4와 YouTube에서 MP3를 만들 때는 `ffmpeg-static`에 포함된 FFmpeg(GPL v3)을 사용합니다.
YouTube 영상 받기에는 yt-dlp(Unlicense)를 사용하며, 앱에 포함하지 않고 처음 사용할 때 공식 GitHub 릴리스에서 내려받아 SHA-256으로 확인합니다.
화면은 Hermes 디자인 언어(짙은 남색 사이드바, 흰 카드, 파란 `#0000F2`, 3~15px 모서리, Oswald·Mona Sans·JetBrains Mono 글꼴)를 따릅니다. 글꼴 라이선스 원문은 `assets/fonts`에 있습니다.

## 오픈소스

이 앱의 코드는 MIT 라이선스입니다. 포함된 구성 요소의 라이선스와 고지는 `THIRD_PARTY_NOTICES.md`에 있습니다.
Electron과 Chromium의 고지는 실행 폴더의 라이선스 파일에서도 확인할 수 있습니다.
이 앱은 Apple, Convertio 또는 한글과컴퓨터가 만든 공식 제품이 아닙니다.
