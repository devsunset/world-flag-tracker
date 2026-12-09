World Flag Tracker - 실행 및 배포 안내
====================================

0. 현재 배포 구성
----------------
- 웹 클라이언트: https://world-flag-tracker.web.app (Firebase Hosting 정적 배포)
- 백엔드 API: https://sunsetserver.mooo.com:4001 (클라우드 서버에서 Node.js 직접 HTTPS 실행)
- 로컬 개발 웹: http://localhost:3000
- 로컬 개발 API: http://127.0.0.1:4001을 사용하려면 client/src/App.tsx의 API_BASE_URL을 로컬 주소로 바꾸세요.
- 현재 client/src/App.tsx의 API_BASE_URL은 https://sunsetserver.mooo.com:4001로 설정되어 있습니다.
  Vite 개발 서버 프록시는 사용하지 않고, 클라이언트가 API 서버를 직접 호출합니다.

1. 구성
------
- client: React + TypeScript + Vite 지도 화면
  - 빌드 명령: npm run build (tsc && vite build), 결과물은 client/dist 아래에 생성됩니다.
  - 모든 백엔드 API 호출은 credentials: 'include'로 세션 쿠키를 함께 보냅니다.
- server: Node.js + Express REST API (JavaScript, 별도 TypeScript 빌드 단계 없음)
  - 실행 파일: server/index.js
  - package.json의 start:dev는 node index.js와 같습니다.
- database: MongoDB
  - 로컬 Windows 개발 환경에서는 C:\devspace\MongoDB 아래의 로컬 MongoDB를 사용합니다.
  - 클라우드 서버 환경에서는 Docker 등으로 실행 중인 MongoDB에 server/.env의 URI로 접속합니다.
  - 이 문서에는 실제 비밀번호나 연결 비밀 URI를 적지 않습니다.

방문 기록은 MongoDB에 사용자 계정별로 저장됩니다. 로그인 세션은 서버가 발급하는
HttpOnly 쿠키로 유지됩니다. 첫 지도 화면은 브라우저 언어 설정의 국가 코드에 맞춰
이동하며, 국가 코드를 찾지 못하면 대한민국을 표시합니다. 기기 위치 권한은 요청하지
않습니다.

2. 서버 환경 변수
----------------
server\.env.sample을 server\.env로 복사한 뒤 실제 값을 입력합니다.
server\.env는 비밀 설정 파일이므로 저장소에 올리거나 공유하지 않습니다.

필수 및 주요 변수:
- MONGODB_URI: 앱 접속용 MongoDB URI
- MONGODB_SHUTDOWN_URI: MongoDB 종료 스크립트 전용 URI
- MONGODB_DB: 기본 데이터베이스 이름 (미설정 시 world_flag_tracker)
- PORT: 기본값 4001
- HOST: 외부 접속이 필요하면 0.0.0.0, 로컬 전용이면 127.0.0.1
  - HOST=127.0.0.1이면 외부 도메인이나 외부 IP로는 접속되지 않습니다.
- CORS_ORIGIN: 허용할 웹 출처를 정확히 한 개 지정합니다.
  - 운영 기본값: https://world-flag-tracker.web.app
  - 로컬 개발에서 쿠키가 포함된 API 호출을 테스트하려면 http://localhost:3000으로 맞춥니다.
  - 출처 끝에 슬래시를 붙이지 않습니다. 자격 증명 요청은 와일드카드(별표)로 허용할 수 없습니다.

HTTPS 직접 실행 설정:
- USE_HTTPS=true로 설정하면 Node.js가 https.createServer로 직접 HTTPS 서버를 엽니다.
- USE_HTTPS=false이면 http.createServer로 실행합니다.
- SSL_KEY_PATH: 개인키 파일 경로 (기본 예시 ./private.key)
- SSL_CERT_PATH: 인증서 파일 경로 (기본 예시 ./certificate.crt)
  - 상대 경로는 server 폴더 기준으로 해석됩니다.
  - 인증서는 API 도메인(sunsetserver.mooo.com)과 일치해야 하고, 필요하면 체인 인증서를 포함하세요.
  - 개인키는 서버에서만 읽을 수 있도록 권한을 제한하세요.
- USE_HTTPS=true이면 세션 쿠키에 Secure와 SameSite=None이 적용됩니다.
  USE_HTTPS=false이면 SameSite=Lax를 사용합니다.

3. MongoDB 인증
--------------
MongoDB 인증은 사용자가 생성된 데이터베이스에서 검증됩니다. 연결 URI의 데이터베이스와
인증 소스(authSource)가 서로 다를 수 있습니다.

- 앱 사용자가 admin 데이터베이스에 생성되어 있으면 경로의 DB는 world_flag_tracker여도
  authSource=admin으로 설정해야 Authentication failed를 피할 수 있습니다.
- 앱 사용자가 world_flag_tracker 데이터베이스에 생성되어 있으면 authSource=world_flag_tracker를 사용합니다.
- 다른 모듈에서 성공하는 URI가 있다면 사용자명, 비밀번호 인코딩, authSource를 먼저 대조하세요.
- 종료 전용 URI는 SHUTDOWN 명령용으로 admin 인증을 사용하는 예시가 기본값입니다.

앱 계정 비밀번호와 연결 URI는 server\.env에서 관리합니다. 연결 URI에 #이 포함될 경우
%23으로 URL 인코딩해야 합니다. MongoDB는 비밀번호를 복호화 가능한 암호문으로 저장하지
않으며 SCRAM 검증값을 사용합니다. URI의 %23 표기는 URL 구문 처리이며 암호화가 아닙니다.

MongoDB를 인증 없이 네트워크에 공개하지 마세요. 로컬 Windows 환경의 mongod.cfg와 DB 파일은
C:\devspace\MongoDB 아래에 있으며, 보안 설정은 security.authorization: enabled를 유지하세요.
클라우드/Docker 환경에서는 컨테이너 포트 공개 방식에 맞춰 127.0.0.1:27017 또는 서비스 이름을 사용하세요.

4. 로컬 실행 (Windows exec 폴더)
--------------------------------
실행 파일은 루트의 exec 폴더에 있습니다.

  cd exec

개별 시작:

  mongodb-start.bat
  server-start.bat
  client-start.bat

통합 시작/종료:

  start-all.bat
  stop-all.bat

start-all.bat은 MongoDB를 확인한 뒤 서버와 client를 각각 별도 콘솔 창에서 실행합니다.
server-start.bat은 MongoDB를 먼저 확인한 뒤 API를 시작합니다.
브라우저에서 http://localhost:3000 으로 접속하세요.

로컬에서 API까지 로컬 서버로 테스트하려면 사전에 다음을 맞춥니다.
- client/src/App.tsx의 API_BASE_URL을 http://127.0.0.1:4001로 변경합니다.
- server/.env의 HOST를 127.0.0.1 또는 0.0.0.0으로 설정합니다.
- 쿠키가 필요한 로컬 테스트에서는 CORS_ORIGIN을 http://localhost:3000으로 설정합니다.

5. 빌드 및 직접 실행
-------------------
클라이언트 의존성 설치 및 프로덕션 빌드:

  cd client
  npm install
  npm run build

클라이언트 개발 서버:

  cd client
  npm run dev

주의: 현재 Vite 프록시는 사용하지 않습니다. client/src/App.tsx의 API_BASE_URL이
실제 호출 대상입니다. 배포 빌드 전에는 운영 API 주소가 맞는지 반드시 확인하세요.

서버 의존성 설치 및 실행:

  cd server
  npm install
  npm run start:dev

서버는 TypeScript 컴파일 단계가 없는 Node.js JavaScript입니다. 구문 확인은
server 폴더에서 node --check index.js로 할 수 있습니다.

6. 운영 서버 실행 (server 폴더 셸 스크립트)
------------------------------------------
Ubuntu/Git Bash 등 Bash 환경에서는 server 폴더의 스크립트를 사용할 수 있습니다.

  cd server
  chmod +x start.sh stop.sh
  ./start.sh

- start.sh는 nohup으로 node index.js를 백그라운드(&) 실행합니다.
- 로그는 server/server.log, 프로세스 번호는 server/server.pid에 저장됩니다.
- 로그 확인: tail -f server.log
- 종료: ./stop.sh

start.sh는 HOST와 PORT가 환경에 없을 때 HOST=0.0.0.0, PORT=4001을 기본값으로 내보냅니다.
다만 index.js의 .env 로더는 이미 설정된 환경 변수를 덮어쓰지 않으므로, 운영 .env에는
HOST=0.0.0.0을 명시하는 편이 분명합니다.

루트 exec 폴더의 server-start.sh를 사용하는 경우 로그와 PID는 루트의 .runtime 폴더 아래
.runtime/server.log와 .runtime/server.pid에 저장됩니다. 종료 방식은 사용하는 시작 방식에 맞게
server/stop.sh 또는 exec/server-stop.sh 중 하나를 선택하세요.

7. 클라이언트 배포 (Firebase Hosting)
-------------------------------------
1) client/src/App.tsx의 API_BASE_URL이 운영 주소인지 확인합니다.
2) 빌드합니다.

  cd client
  npm install
  npm run build

3) Firebase에 배포합니다.

  firebase deploy --only hosting

배포 후 기존 브라우저 캐시가 있을 수 있으니 새로고침하거나 시크릿 창에서 확인하세요.
쿠키 속성(SameSite)이 변경된 배포 직후에는 다시 로그인해야 할 수 있습니다.

8. 종료
------
로컬 exec 환경:

  client-stop.bat
  server-stop.bat
  mongodb-stop.bat

운영 서버 폴더 방식:

  cd server
  ./stop.sh

MongoDB 종료 bat 또는 종료 스크립트는 server\.env의 종료 전용 계정으로 인증한 뒤 정상 종료
명령을 보냅니다. server\.env를 지우면 앱과 종료용 MongoDB URI를 다시 설정해야 합니다.

9. Bash 스크립트 (exec 폴더)
---------------------------
각 bat과 같은 개별 스크립트 및 통합 스크립트도 exec 폴더에 있습니다.

  cd exec
  bash mongodb-start.sh
  bash server-start.sh
  bash client-start.sh
  bash start-all.sh

종료:

  bash client-stop.sh
  bash server-stop.sh
  bash mongodb-stop.sh
  bash stop-all.sh

Git Bash에서 실행하면 Windows bat으로 연결됩니다. Linux/macOS Bash에서는
server/client 프로세스가 백그라운드에서 실행되고 로그는 .runtime 폴더에 저장됩니다.
POSIX 환경에서 MongoDB를 시작하려면 mongod와 인증 설정이 필요합니다. MONGOD_CONFIG
환경 변수에 mongod 설정 파일 경로를 지정하세요.

10. 점검 및 트러블슈팅
----------------------
API에 접속되지 않을 때:
- server/.env의 HOST가 0.0.0.0인지, 클라우드 방화벽/보안 그룹에서 4001 포트가 열렸는지 확인합니다.
- 도메인 DNS가 현재 서버 공인 IP를 가리키는지 확인합니다.
- server/server.log 또는 .runtime/server.log에서 시작 오류를 확인합니다.
- 로컬 확인 예시: curl -k https://sunsetserver.mooo.com:4001/api/health

Authentication failed가 발생할 때:
- MONGODB_URI의 사용자, URL 인코딩된 비밀번호, 데이터베이스 경로, authSource를 확인합니다.
- 사용자가 admin에 있으면 authSource=admin을 사용합니다.
- Docker MongoDB의 초기 계정과 .env 계정이 같은지 확인합니다.

CORS 오류가 발생할 때:
- 브라우저 요청의 Origin이 CORS_ORIGIN과 정확히 일치하는지 확인합니다.
- 서버 응답에 Access-Control-Allow-Origin과 Access-Control-Allow-Credentials가 있는지 확인합니다.
- POST/PUT/DELETE는 OPTIONS 사전 요청이 먼저 성공해야 하므로 서버 재시작 후 확인합니다.
- 클라이언트 수정 후에는 반드시 다시 빌드해 Firebase에 재배포해야 합니다.

HTTPS 오류가 발생할 때:
- Firebase(HTTPS)에서 HTTP API를 호출하면 혼합 콘텐츠로 차단될 수 있습니다.
- 인증서 도메인, 개인키, 체인 파일, SSL_KEY_PATH와 SSL_CERT_PATH 경로를 확인합니다.
- 인증서 경로의 상대 경로는 server 폴더 기준입니다.

11. 인증 계정 재설정
------------------
현재 로컬 MongoDB의 인증 사용자와 server\.env가 맞춰져 있습니다. .env를 새로 만들거나
MongoDB 데이터 디렉터리를 교체하면 계정 및 연결 URI를 다시 구성해야 합니다.
MongoDB를 인증 없이 네트워크에 공개하지 마세요. DB 인증 설정을 바꿀 때는 mongod.cfg의
security.authorization을 유지하고 서버와 DB 접속을 모두 인증된 URI로 설정하세요.
