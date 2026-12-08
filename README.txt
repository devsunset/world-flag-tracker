World Flag Tracker - 로컬 실행 안내
====================================

1. 구성
------
- client: React + TypeScript + Vite 지도 화면
- server: Node.js + Express REST API
- database: 로컬 MongoDB 8.2.12
- MongoDB 설치 위치: C:\devspace\MongoDB
- MongoDB 데이터: C:\devspace\MongoDB\data\db
- API 주소: http://127.0.0.1:4000
- 웹 화면: http://localhost:3000

방문 기록은 MongoDB에 사용자 계정별로 저장됩니다. 로그인 세션은 서버가 발급하는
HttpOnly 쿠키로 유지됩니다. MongoDB는 127.0.0.1에만 바인딩되어 있습니다.
첫 지도 화면은 브라우저 언어 설정의 국가 코드에 맞춰 이동하며, 국가 코드를 찾지
못하면 대한민국을 표시합니다. 기기 위치 권한은 요청하지 않습니다.

2. MongoDB 인증
--------------
mongod.cfg에 security.authorization: enabled가 설정되어 있습니다.
앱 연결 계정은 world_flag_tracker_app이며 world_flag_tracker 데이터베이스의
readWrite 권한만 갖습니다. MongoDB 종료용 계정과 비밀 URI는 별도로 생성되어
server\.env 안에 저장됩니다.
server\.env.sample에는 필요한 환경 변수 이름만 예시로 기록되어 있으며 실제 비밀번호는
포함하지 않습니다. 실행 환경에서 이 샘플을 .env로 복사하고 계정 정보를 입력합니다.

앱 계정 비밀번호와 연결 URI는 server\.env에서 관리합니다. 연결 URI에 #이 포함될
경우 %23으로 URL 인코딩해야 합니다. 비밀번호를 문서나 저장소에 직접 기록하지 마세요.

MongoDB는 비밀번호를 복호화 가능한 암호문으로 저장하지 않습니다. MongoDB의
SCRAM 인증 방식이 salt가 포함된 검증값을 저장하고, 로그인 때 입력값을 검증합니다.
URI의 %23 표기는 URL 구문 처리이며 암호화가 아닙니다. server\.env는 비밀 설정
파일이므로 공유하거나 외부에 올리지 마세요. 이 파일은 .gitignore에 포함되어 있습니다.
mongod.cfg 및 DB 파일은 C:\devspace\MongoDB 아래에 있습니다.

3. 실행
------
실행 파일은 루트의 exec 폴더에 있습니다. 해당 폴더로 이동해 실행합니다.

  cd exec

개별 시작:

  mongodb-start.bat
  server-start.bat
  client-start.bat

통합 시작/종료:

  start-all.bat
  stop-all.bat

start-all.bat은 MongoDB를 확인한 뒤 서버와 client를 각각 별도 콘솔 창에서 실행합니다.
스크립트가 프로젝트 경로를 자동 계산하므로 다른 현재 디렉터리에서 호출해도 됩니다.

server-start.bat은 MongoDB를 먼저 확인한 뒤 API를 시작합니다. client-start.bat은
Vite 개발 서버를 실행합니다. 브라우저에서 http://localhost:3000 으로 접속하세요.

각 bat 파일은 실행 중인 터미널 창을 유지합니다. 서버 로그를 확인하려면 창을
그대로 두세요. 브라우저에서 접속할 때 API가 먼저 실행되어 있어야 합니다.

4. 빌드 및 직접 실행
-------------------
클라이언트 의존성 설치 및 프로덕션 빌드:

  cd client
  npm install
  npm run build

클라이언트 개발 서버:

  cd client
  npm run dev

서버 의존성 설치 및 실행:

  cd server
  npm install
  npm run start:dev

서버는 TypeScript 컴파일 단계가 없는 Node.js JavaScript입니다. 구문 확인은
server 폴더에서 node --check index.js로 할 수 있습니다.

5. 종료
------
  client-stop.bat
  server-stop.bat
  mongodb-stop.bat

MongoDB 종료 bat은 server\.env의 종료 전용 계정으로 인증한 뒤 정상 종료 명령을
보냅니다. server\.env를 지우면 앱과 종료용 MongoDB URI를 다시 설정해야 합니다.

6. Bash 스크립트
----------------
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

7. 인증 계정 재설정
------------------
현재 로컬 MongoDB의 인증 사용자와 server\.env가 맞춰져 있습니다. .env를 새로
만들거나 MongoDB 데이터 디렉터리를 교체하면 계정 및 연결 URI를 다시 구성해야 합니다.
MongoDB를 인증 없이 네트워크에 공개하지 마세요. DB 인증 설정을 바꿀 때는 mongod.cfg의
security.authorization을 유지하고 서버·DB 접속을 모두 인증된 URI로 설정하세요.
