# Lab_5 — Bruno OpenCollection

Колекція для коміту `ff944e0db5b96bb1eac09d3c4d6add150d285370` репозиторію Mars-back/Backend.

## Запуск

1. Розпакувати `bruno_collection` у `D:\projects\Backend\lab_5`.
2. Запустити Docker Compose. User Service: `http://127.0.0.1:8085`; Expense Service: `http://127.0.0.1:8086`.
3. Для прямого gRPC підключення опублікувати порт User Service **тільки на loopback**: `127.0.0.1:50051:50051` у `ports` сервісу `user-service`. Перезапустити лише цей сервіс. Протофайл уже включено до колекції; якщо Bruno не підхопить його, у Collection → Protobuf додати `proto/auth.proto`.
4. Налаштувати змінні процесу (такий самий спосіб, як у lab_4). У PowerShell:

```powershell
$env:TEST_ADMIN_USERNAME = "administrator"
$secure = Read-Host "Administrator password" -AsSecureString
$env:TEST_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new("", $secure).Password
$env:BRUNO_TEST_SUFFIX = [guid]::NewGuid().ToString("N").Substring(0, 12)
$env:BRUNO_TEST_PASSWORD = "Lab5-" + [guid]::NewGuid().ToString("N")
```

Запускати Bruno з цього ж процесу PowerShell (закрити вже відкритий GUI, потім запустити `Bruno.exe` з його фактичного шляху), або Bruno CLI з цієї консолі. Для GUI також можна використати локальний `.env` у каталозі колекції, якщо встановлена версія підтримує цей спосіб; не комітити його. Не вставляти реальні паролі в YAML. Якщо пароль адміністратора містить лапки чи зворотні слеші, перевірити сформоване JSON-тіло логіну (JSON escaping).
5. У Bruno: Open Collection → `bruno_collection`. Запускати папки за порядком `Healthcheck`, `Auth`, `Users`, `Accounts`, `Categories`, `Records`, `JSON-RPC`, `gRPC`, `Cleanup`. Виконувати запити послідовно, зупинитися при першій неочікуваній помилці. Для кожного нового повного прогону — новий суфікс. Не запускати окремі мутації повторно без перевірки даних.
6. gRPC: у GUI обрати Send для кожного запиту; очікувані коди 0 (OK), 7 (PERMISSION_DENIED), 16 (UNAUTHENTICATED). Hooks `grpc:after-message-receive` / `grpc:after-call-end` потребують версії Bruno, що їх підтримує. Якщо Runner/CLI не підтримує gRPC, виконати папки REST/JSON-RPC через Runner/CLI, gRPC вручну до Cleanup. JWT отримуються з Auth/Records і зберігаються в runtime vars, не у файлах.

## Тестові дані

Колекція створює нового тестового користувача `lab5_user_<suffix>` з рахунком 150 грн і аудитора `lab5_auditor_<suffix>` без рахунку. Ідентифікатори отримує з відповідей, не використовує фіксовані id реальних користувачів. Після REST/JSON-RPC витрати скасовуються (повернення коштів); Cleanup видаляє тільки власні категорії й аудитора, перевіряє відсутність витрат та баланс 150. Тестовий користувач із рахунком **навмисно залишається**, бо немає API видалення рахунку; видалення користувача створило б осиротілий рахунок. Наявні marian та administrator не змінюються. У разі перерваного запуску спочатку перевірити залишені тестові дані. Тест Admin Missing User використовує ID 2147483647 (припускаємо, що його немає в локальній навчальній БД).

## Склад

106 HTTP-запитів (REST і JSON-RPC), 8 gRPC-запитів, 9 папок. Формат YAML сумісний із OpenCollection; gRPC request structure перевірено за вихідним кодом Bruno. Фактичний запуск колекції у твоєму локальному Bruno ще потрібен.
