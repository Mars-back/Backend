# Лабораторна робота №5

## Тема

Мікросервісна декомпозиція.

## Мета роботи

Розділити монолітний серверний застосунок на два автономні мікросервіси з окремими базами даних. Реалізувати синхронну міжсервісну взаємодію через gRPC (HTTP/2), перевірку JWT та ролей за допомогою gRPC Interceptor і зовнішній інтерфейс JSON-RPC 2.0 over HTTP з підтримкою поодиноких та пакетних запитів.

## Індивідуальне завдання

**Виконав:** Місюрко Мар'ян  
**Група:** ІО-44

Робота є продовженням [лабораторної роботи №4](../lab_4). Збережено індивідуальний варіант №3 — рахунки користувачів (Account), поповнення балансу та списання коштів при створенні витрати. Монолітний застосунок розділено на User Service та Expense Service. Реєстрація, аутентифікація та керування ролями залишилися в сервісі користувачів; фінансові операції перенесено до сервісу витрат.

## Використані технології

- Node.js 22, JavaScript (CommonJS), npm
- Express.js 5, PostgreSQL 16, Sequelize ORM 6 та Sequelize CLI 6
- pg, pg-hstore, Zod 4
- Argon2id, jsonwebtoken (JWT HS256)
- gRPC (`@grpc/grpc-js`), Protocol Buffers (`@grpc/proto-loader`)
- JSON-RPC 2.0 over HTTP
- Docker та Docker Compose
- ESLint 9, Node.js Test Runner (`node:test`)
- Bruno OpenCollection (YAML), Bruno CLI 4.4.0, GitHub Actions

## Структура проєкту

```text
lab_5/
├── .env.example
├── docker-compose.yaml
├── proto/
│   ├── auth.proto
│   └── auth.contract.test.js
├── user-service/
│   ├── .dockerignore
│   ├── Dockerfile
│   ├── eslint.config.mjs
│   ├── package.json
│   ├── package-lock.json
│   ├── server.js
│   ├── scripts/createAdmin.js
│   ├── src/
│   │   ├── config/
│   │   │   ├── auth.js
│   │   │   └── database.js
│   │   ├── database.js
│   │   ├── dto/index.js
│   │   ├── grpc/
│   │   │   ├── contract.js
│   │   │   ├── interceptor.js
│   │   │   └── server.js
│   │   ├── middleware/
│   │   │   ├── authenticate.js
│   │   │   ├── authorize.js
│   │   │   └── errorHandler.js
│   │   ├── migrations/20261208000100-create-users.js
│   │   ├── models/
│   │   │   ├── User.js
│   │   │   └── index.js
│   │   ├── routes/
│   │   │   ├── auth.js
│   │   │   ├── health.js
│   │   │   └── users.js
│   │   ├── schemas/index.js
│   │   └── security/
│   │       ├── admin.js
│   │       ├── identity.js
│   │       ├── password.js
│   │       └── token.js
│   └── tests/
│       ├── password.test.js
│       ├── token.test.js
│       ├── rbac.test.js
│       ├── healthcheck.test.js
│       └── grpc.interceptor.test.js
├── expense-service/
│   ├── .dockerignore
│   ├── Dockerfile
│   ├── eslint.config.mjs
│   ├── package.json
│   ├── package-lock.json
│   ├── server.js
│   ├── src/
│   │   ├── config/database.js
│   │   ├── database.js
│   │   ├── dto/index.js
│   │   ├── grpc/
│   │   │   ├── client.js
│   │   │   └── contract.js
│   │   ├── middleware/
│   │   │   ├── authenticate.js
│   │   │   ├── authorize.js
│   │   │   └── errorHandler.js
│   │   ├── migrations/
│   │   │   ├── 20261208000200-create-accounts.js
│   │   │   ├── 20261208000300-create-categories.js
│   │   │   └── 20261208000400-create-records.js
│   │   ├── models/
│   │   │   ├── Account.js
│   │   │   ├── Category.js
│   │   │   ├── Record.js
│   │   │   └── index.js
│   │   ├── routes/
│   │   │   ├── accounts.js
│   │   │   ├── categories.js
│   │   │   ├── health.js
│   │   │   ├── records.js
│   │   │   └── rpc.js
│   │   ├── rpc/
│   │   │   ├── methods.js
│   │   │   └── protocol.js
│   │   ├── schemas/index.js
│   │   └── services/
│   │       ├── finance.js
│   │       └── recordOperations.js
│   └── tests/
│       ├── auth.test.js
│       ├── finance.integration.test.js
│       ├── grpc.integration.test.js
│       ├── rpc.http.test.js
│       ├── rpc.methods.test.js
│       └── rpc.protocol.test.js
├── bruno_collection/
│   ├── opencollection.yml
│   ├── proto/auth.proto
│   ├── Healthcheck/
│   ├── Auth/
│   ├── Users/
│   ├── Accounts/
│   ├── Categories/
│   ├── Records/
│   ├── JSON-RPC/
│   ├── gRPC/
│   ├── Cleanup/
│   └── README.md
└── README.md
```

| Модуль | Призначення |
|---|---|
| `user-service/src/security/` | Хешування паролів, створення JWT, перевірка актуальної ролі та версії токена, захист останнього адміністратора |
| `user-service/src/grpc/` | gRPC-сервер, завантаження контракту та перехоплення викликів |
| `expense-service/src/grpc/client.js` | Синхронні виклики ValidateToken і CheckUser з передаванням Bearer JWT |
| `expense-service/src/middleware/authenticate.js` | Перетворення gRPC-результатів у контекст аутентифікованого HTTP-запиту |
| `expense-service/src/services/finance.js` | Транзакційні операції з балансом та витратами |
| `expense-service/src/services/recordOperations.js` | Спільний сценарій створення витрати для REST і JSON-RPC |
| `expense-service/src/rpc/protocol.js` | Валідація та обробка JSON-RPC, пакетних запитів і notifications |
| `expense-service/src/rpc/methods.js` | Диспетчеризація методів JSON-RPC та перетворення помилок |
| `proto/auth.proto` | Спільний контракт між мікросервісами |
| `bruno_collection/` | Тестування REST, JSON-RPC та gRPC |

## Архітектура застосунку

```mermaid
flowchart LR
    Client[Bruno / HTTP-клієнт]
    subgraph Services[Docker Compose]
        direction LR
        subgraph U[User Service]
            UHTTP[REST API]
            GRPC[gRPC AuthService]
            Identity[JWT / RBAC / Identity]
            UHTTP --> Identity
            GRPC --> Identity
        end
        subgraph E[Expense Service]
            REST[REST API]
            RPC[JSON-RPC 2.0]
            EA[Authentication / RBAC]
            F[Finance Service]
            REST --> EA
            RPC --> EA
            EA --> F
        end
        subgraph UD[user-data]
            UserDB[(users_lab5)]
        end
        subgraph ED[expense-data]
            ExpenseDB[(expenses_lab5)]
        end
        Identity --> UserDB
        F --> ExpenseDB
        EA -->|gRPC over HTTP/2| GRPC
    end
    Client -->|HTTP :8085| UHTTP
    Client -->|HTTP :8086| REST
    Client -->|POST /rpc :8086| RPC
    Client -.->|gRPC :50051| GRPC
```

User Service володіє даними користувачів і є єдиним сервісом, який створює та перевіряє JWT. Expense Service не отримує ключ підписування JWT та не має прямого доступу до таблиці `users`. Для перевірки токена він звертається до User Service через gRPC. Після підтвердження особи Expense Service перевіряє права на фінансовий ресурс і виконує операцію у власній БД.

## Інфраструктура Docker Compose

| Контейнер | Призначення | Локальний порт |
|---|---|---|
| `user-service` | REST API користувачів та gRPC AuthService | 8085, 50051 |
| `expense-service` | REST API витрат та JSON-RPC | 8086 |
| `user-db` | PostgreSQL, база `users_lab5` | Не опубліковано |
| `expense-db` | PostgreSQL, база `expenses_lab5` | Не опубліковано |

HTTP-сервери всередині контейнерів слухають порт 8080. Порти хоста прив'язані до `127.0.0.1`; доступ до gRPC з Bruno на хості виконується через `127.0.0.1:50051`. Усередині Docker Expense Service використовує адресу `user-service:50051`.

| Мережа | Учасники | Internal |
|---|---|---|
| `user-data` | user-service, user-db | true |
| `expense-data` | expense-service, expense-db | true |
| `services` | user-service, expense-service | false |

Для кожної БД створено окремий Docker Volume: `user_postgres_data` та `expense_postgres_data`. Паролі PostgreSQL також різні. Міграції виконуються автоматично перед запуском відповідного сервісу. Dockerfile використовують Node.js 22, `npm ci --omit=dev` та запускають застосунок від непривілейованого користувача `node`. Спільний `.proto` передається під час збірки через Compose `additional_contexts`.

### Перевірка мережевої ізоляції

Під час локальної перевірки отримано такі результати TCP-з'єднань на порт PostgreSQL 5432:

| Джерело | Власна БД за DNS | Чужа БД за DNS | Власна БД за IP | Чужа БД за IP |
|---|---|---|---|---|
| User Service | connected | timeout | connected | timeout |
| Expense Service | connected | timeout | connected | timeout |

Усі 8 перевірок дали очікувані результати. IP-адреси контейнерів є динамічними; застосунок використовує DNS-імена сервісів, а не фіксовані IP.

## Модель даних

### User Service — users_lab5

| Поле `users` | Тип / обмеження |
|---|---|
| `id` | INTEGER, первинний ключ |
| `name` | Ім'я користувача |
| `username` | Унікальний логін |
| `password_hash` | Хеш Argon2id |
| `role` | user, auditor або admin |
| `token_version` | Цілочисельна версія JWT |

### Expense Service — expenses_lab5

| Сутність | Поля | Призначення |
|---|---|---|
| Account (`accounts`) | id, user_id, balance | Один рахунок на користувача, баланс DECIMAL(12,2) |
| Category (`categories`) | id, name, user_id | Персональна категорія або глобальна (`user_id = null`) |
| Record (`records`) | id, user_id, category_id, created_at, amount | Запис витрати, сума DECIMAL(12,2) |

`accounts.user_id` має обмеження UNIQUE. `categories.user_id` та `records.user_id` посилаються на `accounts.user_id` у базі Expense Service. `records.category_id` посилається на `categories.id`. Від'ємний баланс і некоректна сума витрати обмежуються на рівні БД та валідації застосунку. Зовнішнього ключа між двома базами немає.

```mermaid
erDiagram
    USERS {
        int id PK
        string name
        string username UK
        string password_hash
        string role
        int token_version
    }
    ACCOUNTS {
        int id PK
        int user_id UK
        decimal balance
    }
    CATEGORIES {
        int id PK
        string name
        int user_id FK
    }
    RECORDS {
        int id PK
        int user_id FK
        int category_id FK
        datetime created_at
        decimal amount
    }
    USERS ||..o| ACCOUNTS : "логічний зв'язок через gRPC"
    ACCOUNTS |o--o{ CATEGORIES : owns
    ACCOUNTS ||--o{ RECORDS : contains
    CATEGORIES ||--o{ RECORDS : classifies
```

Пунктирний зв'язок USERS–ACCOUNTS є логічним зв'язком між сервісами, а не SQL foreign key. Глобальна категорія не належить конкретному рахунку.

## Міграції

| Мікросервіс | Міграція | Призначення |
|---|---|---|
| User Service | `20261208000100-create-users.js` | Таблиця користувачів, роль та версія токена |
| Expense Service | `20261208000200-create-accounts.js` | Рахунки, унікальний власник та баланс |
| Expense Service | `20261208000300-create-categories.js` | Персональні та глобальні категорії |
| Expense Service | `20261208000400-create-records.js` | Витрати, зовнішні ключі та обмеження |

Міграції кожного сервісу ведуться незалежно в його таблиці `SequelizeMeta`.

## Аутентифікація та RBAC

Реєстрація виконується через `POST /register` у User Service. Пароль має довжину від 12 до 128 символів і зберігається у вигляді хешу Argon2id. Роль нового користувача завжди `user`. API не дозволяє встановити довільну роль під час реєстрації. Відповідь не містить хешу пароля.

Після успішного входу `POST /login` повертає `access_token` та `token_type: Bearer`. JWT підписується HS256, містить ідентифікатор користувача, роль, версію токена, `iat`, `exp`, issuer та audience. За замовчуванням термін дії — 900 секунд. Під час перевірки токена User Service порівнює роль та версію токена з актуальними значеннями в БД.

При зміні ролі версія токена збільшується. Старий JWT більше не проходить наступну перевірку. Видалення користувача також робить його токен недійсним. Адміністративні операції захищено транзакцією та advisory lock PostgreSQL, щоб не допустити видалення або пониження ролі останнього адміністратора.

| Роль | Повноваження |
|---|---|
| `user` | Власний профіль, рахунок, персональні й доступні глобальні категорії, власні витрати |
| `auditor` | Читання користувачів, рахунків, категорій та витрат; без фінансових мутацій |
| `admin` | Читання та дозволені зміни ресурсів, керування ролями, глобальні категорії |

## gRPC та Protobuf

### Контракт

Спільний файл [proto/auth.proto](./proto/auth.proto) описує два unary-методи:

```proto
syntax = "proto3";

package auth;

service AuthService {
    rpc ValidateToken (ValidateTokenRequest) returns (ValidateTokenResponse);
    rpc CheckUser (CheckUserRequest) returns (CheckUserResponse);
}

message ValidateTokenRequest {
    string token = 1;
}

message ValidateTokenResponse {
    bool is_valid = 1;
    string user_id = 2;
    repeated string roles = 3;
}

message CheckUserRequest {
    int32 user_id = 1;
}

message CheckUserResponse {
    bool exists = 1;
}
```

Метод `ValidateToken` відповідає контракту методичних вказівок. Додатковий `CheckUser` дозволяє адміністратору перевірити існування іншого користувача перед операцією з його фінансовими даними.

У JavaScript контракт завантажується через `@grpc/proto-loader`, а `@grpc/grpc-js` створює опис сервісу та клієнтські stubs під час виконання. Окремі згенеровані файли не потрібні. Контрактні тести перевіряють unary-методи, наявність клієнтських функцій та серіалізацію/десеріалізацію повідомлень Protobuf в обох сервісах.

### gRPC Interceptor

У `user-service/src/grpc/interceptor.js` реалізовано нативний серверний interceptor `grpc.ServerInterceptingCall`. Він перехоплює metadata до виклику обробника методу, отримує один Bearer JWT, перевіряє особу та допустимі ролі. Контекст перевіреної особи передається обробнику через WeakMap, ключем якої є metadata виклику.

| Метод | user | auditor | admin |
|---|---|---|---|
| ValidateToken | Так | Так | Так |
| CheckUser | Ні | Ні | Так |

Якщо токен передано і в metadata, і в тілі `ValidateTokenRequest`, значення повинні збігатися. Токен у тілі без metadata не є достатнім для доступу. Обробник не виконується для неавторизованого виклику.

| gRPC-статус | Значення |
|---|---|
| 0 `OK` | Виклик виконано |
| 3 `INVALID_ARGUMENT` | Некоректний ID для CheckUser |
| 7 `PERMISSION_DENIED` | Недостатньо прав |
| 16 `UNAUTHENTICATED` | Відсутній або недійсний JWT |
| 14 `UNAVAILABLE` | Сервіс недоступний |
| 4 `DEADLINE_EXCEEDED` | Вичерпано час очікування |

### gRPC-клієнт Expense Service

Клієнт використовує `authorization: Bearer <token>` у gRPC Metadata. Для кожного виклику встановлено deadline у три секунди. Відповідь `ValidateToken` містить ідентифікатор та актуальну роль. Якщо власник ресурсу збігається з перевіреним користувачем, додатковий `CheckUser` не потрібен. Для дозволеної операції адміністратора над чужим ресурсом Expense Service викликає `CheckUser` і повертає 404, якщо користувача немає.

Таким чином, користувацька БД не дублюється у сервісі витрат, а JWT не перевіряється за копією секретного ключа.

### Діаграма послідовності створення витрати

```mermaid
sequenceDiagram
    actor Client as Клієнт
    participant E as Expense Service
    participant I as gRPC Interceptor
    participant U as User Service
    participant UDB as User DB
    participant EDB as Expense DB
    Client->>E: POST /record або POST /rpc (Bearer JWT)
    E->>I: ValidateToken + authorization metadata
    I->>UDB: Перевірка користувача, ролі та token_version
    UDB-->>I: Актуальні дані
    alt Токен недійсний
        I-->>E: UNAUTHENTICATED
        E-->>Client: HTTP 401
    else Токен дійсний
        I->>U: Передавання перевіреного контексту
        U-->>E: is_valid, user_id, roles
        E->>E: Перевірка ролі, params та власника
        opt Admin створює витрату для іншого користувача
            E->>I: CheckUser + authorization metadata
            I->>U: Дозволений виклик
            U->>UDB: Пошук цільового користувача
            UDB-->>U: Результат пошуку
            U-->>E: exists
        end
        alt Операцію дозволено
            E->>EDB: Транзакція: блокування рахунку та категорії
            EDB-->>E: Поточний баланс і категорія
            alt Достатньо коштів та категорія доступна
                E->>EDB: Списання коштів, створення витрати, COMMIT
                EDB-->>E: Створений запис
                E-->>Client: REST 201 або JSON-RPC result
            else Фінансова помилка
                E->>EDB: ROLLBACK
                E-->>Client: REST або JSON-RPC error
            end
        else Операцію заборонено
            E-->>Client: REST або JSON-RPC error
        end
    end
```

## Реалізація REST API

### User Service (`http://127.0.0.1:8085`)

| Метод | Маршрут | Доступ | Успішний статус |
|---|---|---|---|
| GET | `/healthz/live` | Публічний | 200 |
| GET | `/healthz/ready` | Публічний | 200 |
| POST | `/register` | Публічний | 201 |
| POST | `/login` | Публічний | 200 |
| GET | `/users` | auditor, admin | 200 |
| GET | `/user/:user_id` | Власник, auditor, admin | 200 |
| PATCH | `/user/:user_id/role` | admin | 200 |
| DELETE | `/user/:user_id` | admin | 204 |

### Expense Service (`http://127.0.0.1:8086`)

| Метод | Маршрут | Доступ | Успішний статус |
|---|---|---|---|
| GET | `/healthz/live` | Публічний | 200 |
| GET | `/healthz/ready` | Публічний | 200 |
| PUT | `/account/me` | user, admin (власний рахунок) | 201 або 200 |
| GET | `/account/:user_id` | Власник, auditor, admin | 200 |
| POST | `/account/:user_id/top-up` | Власник з роллю user, admin | 200 |
| GET | `/category` | user, auditor, admin | 200 |
| POST | `/category` | user, admin | 201 |
| POST | `/category/global` | admin | 201 |
| DELETE | `/category/:category_id` | Власник персональної категорії, admin | 204 |
| POST | `/record` | user, admin | 201 |
| GET | `/record?user_id=...&category_id=...` | user, auditor, admin | 200 |
| GET | `/record/:record_id` | Власник, auditor, admin | 200 |
| DELETE | `/record/:record_id` | Власник з роллю user, admin | 204 |
| POST | `/rpc` | Аутентифікований клієнт; create_record — user, admin | 200 або 204 |

Для захищених маршрутів необхідно передавати заголовок `Authorization: Bearer <access_token>`. Звичайний користувач бачить лише власні витрати, власні та глобальні категорії. Auditor має доступ до читання, але не до зміни фінансових даних. Для отримання списку витрат потрібно вказати хоча б один фільтр — `user_id` або `category_id`.

## Бізнес-логіка рахунків

На відміну від монолітної версії, реєстрація користувача не створює рахунок в іншій БД. Після отримання JWT клієнт виконує `PUT /account/me`. Перший виклик створює рахунок із нульовим балансом та повертає 201; повторний повертає наявний рахунок зі статусом 200. Операція ідемпотентна, унікальність власника додатково контролюється БД.

Поповнення, створення та видалення витрат виконуються через спільні функції `finance.js`. Для захисту від конкурентних змін використовуються транзакції Sequelize та блокування рядка рахунку `FOR UPDATE`. Сума обробляється в цілих копійках, а у PostgreSQL зберігається як DECIMAL(12,2). Категорія має бути глобальною або належати власнику витрати.

При створенні витрати перевіряється достатність коштів. Баланс оновлюється разом зі створенням запису в одній транзакції. При видаленні витрати кошти повертаються на рахунок у тій самій транзакції, а повторне видалення повертає 404 без повторного зарахування. Видалення використаної категорії через API повертає 409.

| Операція | Баланс |
|---|---:|
| Створення рахунку | 0,00 |
| Поповнення на 150 | 150,00 |
| Створення витрати 100 | 50,00 |
| Створення витрати 45,50 | 4,50 |
| Спроба списати 10 | 4,50 (відхилено) |
| Видалення обох витрат | 150,00 |

## JSON-RPC 2.0

У Expense Service реалізовано маршрут `POST /rpc`. Він використовує той самий механізм аутентифікації та спільну операцію `createAuthorizedRecord`, що й REST-маршрут `POST /record`. Таким чином, дві форми API не дублюють бізнес-логіку та правила авторизації.

### Single Request

Заголовки: `Content-Type: application/json`, `Authorization: Bearer <access_token>`.

```json
{
    "jsonrpc": "2.0",
    "method": "create_record",
    "params": {
        "user_id": 1,
        "category_id": 2,
        "amount": 25.50
    },
    "id": 1
}
```

Приклад успішної відповіді:

```json
{
    "jsonrpc": "2.0",
    "result": {
        "record_id": 101,
        "status": "created"
    },
    "id": 1
}
```

Значення ID у прикладах умовні. Для виконання запитів необхідно використовувати фактичні ID користувача та доступних категорій, а рахунок має містити достатній баланс.

### Batch Request

Приклад із методичних вказівок:

```json
[
    {
        "jsonrpc": "2.0",
        "method": "create_record",
        "params": { "user_id": 1, "category_id": 2, "amount": 100.0 },
        "id": 1
    },
    {
        "jsonrpc": "2.0",
        "method": "create_record",
        "params": { "user_id": 1, "category_id": 3, "amount": 45.5 },
        "id": 2
    }
]
```

Приклад відповіді:

```json
[
    {
        "jsonrpc": "2.0",
        "result": { "record_id": 101, "status": "created" },
        "id": 1
    },
    {
        "jsonrpc": "2.0",
        "result": { "record_id": 102, "status": "created" },
        "id": 2
    }
]
```

Елементи batch обробляються послідовно та незалежно. Пакет не є однією спільною транзакцією: помилка одного запиту не скасовує вже виконані витрати та не перешкоджає обробці наступних елементів.

### Notifications

Запит без поля `id` є notification. Коректний notification виконує операцію, але не включається до масиву відповідей. Якщо всі запити в пакеті є notifications, сервер повертає HTTP 204 без тіла. Поле `id: null` не є відсутнім ідентифікатором.

### Помилки JSON-RPC

| Код | Значення |
|---|---|
| -32700 | Parse error |
| -32600 | Invalid Request |
| -32601 | Method not found |
| -32602 | Invalid params |
| -32603 | Internal error |
| -32001 | Unauthorized (прикладна помилка) |
| -32003 | Forbidden |
| -32004 | Not found |
| -32009 | Conflict |
| -32010 | Insufficient funds |
| -32050 | Помилка або недоступність міжсервісної взаємодії |

Приклад відповіді на невідомий метод:

```json
{
    "jsonrpc": "2.0",
    "error": { "code": -32601, "message": "Method not found" },
    "id": 3
}
```

JSON-RPC помилки окремих викликів повертаються в JSON-RPC envelope. Некоректний JSON на HTTP-рівні повертає 400 з кодом -32700; проблеми аутентифікації всього HTTP-запиту повертаються через REST-обробник помилок. Порожній масив є некоректним JSON-RPC-запитом. Розмір тіла обмежено 100 KB, пакет — 20 елементами, неправильний Content-Type повертає 415.

## Валідація та обробка помилок

Для перевірки вхідних даних використовується Zod. Валідуються ID (додатні цілі числа в межах int32), назви, облікові дані, ролі, суми та дозволені поля об'єктів. Сума має бути додатною, з точністю не більше двох знаків після коми. DTO формують відповіді без внутрішніх полів аутентифікації.

REST API використовує єдиний формат помилок:

```json
{
    "error": "insufficient_funds",
    "message": "Insufficient funds"
}
```

| HTTP-статус | Призначення |
|---|---|
| 200 | Успішне отримання або оновлення |
| 201 | Ресурс створено |
| 204 | Успішне видалення або відповідь без тіла |
| 400 | Некоректні дані, недостатньо коштів |
| 401 | Відсутній або недійсний JWT |
| 403 | Недостатньо прав |
| 404 | Ресурс не знайдено або недоступний користувачу |
| 409 | Конфлікт даних або обмежень бізнес-логіки |
| 413 | Перевищено ліміт запиту |
| 415 | Непідтримуваний Content-Type |
| 500 | Внутрішня помилка |
| 502 | Некоректний результат або інша помилка gRPC |
| 503 | User Service недоступний або база не готова |
| 504 | Вичерпано deadline gRPC |

## Інструкція з запуску

Необхідні Git, Docker та Docker Compose з підтримкою `additional_contexts`, Node.js 22 і npm для локальних тестів та Bruno CLI.

З кореня репозиторію:

```bash
cd lab_5
```

### Змінні середовища

Створити `.env` за шаблоном `.env.example`, якщо його ще немає. Не перезаписувати наявний файл з актуальними паролями баз даних.

| Змінна | Призначення |
|---|---|
| `USER_API_PORT` | HTTP-порт User Service на хості, 8085 |
| `EXPENSE_API_PORT` | HTTP-порт Expense Service на хості, 8086 |
| `USER_DB_PASSWORD` | Пароль PostgreSQL сервісу користувачів |
| `EXPENSE_DB_PASSWORD` | Пароль PostgreSQL сервісу витрат |
| `JWT_SECRET_KEY` | Випадковий ключ JWT з 64 hex-символів |
| `JWT_EXPIRES_IN` | Термін дії JWT у секундах, 900 |

Для нового середовища створити файл із шаблону.

Linux/macOS/Git Bash:

```bash
[ -f .env ] || cp .env.example .env
```

Windows PowerShell:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Встановити власні паролі для обох PostgreSQL та випадковий JWT-ключ. Наприклад, згенерувати 64 hex-символи командою `node -p 'require("node:crypto").randomBytes(32).toString("hex")'` у Bash або через PowerShell:

```powershell
'console.log(require("node:crypto").randomBytes(32).toString("hex"))' | node
```

Згенероване значення вставити в `JWT_SECRET_KEY` локального `.env`. Не публікувати паролі та ключі у Git.

### Збірка та запуск

```bash
docker compose config -q
docker compose up -d --build
docker compose ps
```

Перевірка API:

- http://127.0.0.1:8085/healthz/live
- http://127.0.0.1:8085/healthz/ready
- http://127.0.0.1:8086/healthz/live
- http://127.0.0.1:8086/healthz/ready

Перевірка міграцій:

```bash
docker compose exec -T user-service npm run db:migrate:status
docker compose exec -T expense-service npm run db:migrate:status
```

### Створення першого адміністратора

Зареєструвати користувача через `POST http://127.0.0.1:8085/register` з полями `name`, `username`, `password`. Наприклад, обрати логін `administrator` та власний пароль довжиною щонайменше 12 символів. Після успішної реєстрації виконати:

```bash
docker compose exec -T user-service npm run create:admin -- administrator
```

Скрипт призначає роль admin лише за відсутності іншого адміністратора. Якщо адміністратор уже існує, повторно створювати його не потрібно. Після зміни ролі виконати новий `/login` для отримання актуального JWT.

### Створення звичайного рахунку

Зареєструвати звичайного користувача, увійти через `/login` та виконати `PUT http://127.0.0.1:8086/account/me` із його Bearer JWT. Після цього доступні створення персональних категорій, поповнення та створення витрат. Для перевірки Batch необхідні доступні категорії та достатній баланс.

### Зупинка застосунку

```bash
docker compose down
```

Дані обох PostgreSQL зберігаються у Docker Volumes.

## Автоматизоване тестування

### Модульні тести та ESLint

З директорії `lab_5`:

```bash
cd user-service
npm ci
npm run lint
npm run test:unit
node --test ../proto/auth.contract.test.js
cd ../expense-service
npm ci
npm run lint
npm run test:unit
node --test ../proto/auth.contract.test.js
cd ..
```

| Файл | Що перевіряється |
|---|---|
| `user-service/tests/password.test.js` | Хешування та перевірка паролів |
| `user-service/tests/token.test.js` | Підпис, термін дії та claims JWT |
| `user-service/tests/rbac.test.js` | Розмежування прав |
| `user-service/tests/healthcheck.test.js` | Healthcheck |
| `user-service/tests/grpc.interceptor.test.js` | Нативний interceptor із реальним локальним gRPC-сервером |
| `expense-service/tests/auth.test.js` | Bearer metadata, помилки gRPC, перевірка цільового користувача |
| `expense-service/tests/rpc.protocol.test.js` | Single, Batch, notifications, некоректні запити |
| `expense-service/tests/rpc.methods.test.js` | Методи JSON-RPC та прикладні помилки |
| `expense-service/tests/rpc.http.test.js` | HTTP-інтерфейс JSON-RPC |
| `proto/auth.contract.test.js` | Контракт, stubs та Protobuf-серіалізація |

### Фінансовий інтеграційний тест

Тест використовує окремий тимчасовий рахунок у PostgreSQL та перевіряє конкурентні операції, відмову при недостатньому балансі, обмеження БД, повернення коштів і захист від подвійного повернення. Тестові фінансові ресурси прибираються в `finally`.

Запускати після готовності контейнерів. З директорії `lab_5` у PowerShell:

```powershell
$testsPath = (Resolve-Path '.\expense-service\tests').Path
docker compose run --rm --no-deps --volume "${testsPath}:/app/tests:ro" expense-service npm run test:integration
```

Для Linux/macOS/Git Bash:

```bash
docker compose run --rm --no-deps \
  --volume "$PWD/expense-service/tests:/app/tests:ro" \
  expense-service npm run test:integration
```

### gRPC Integration Tests

Тест `expense-service/tests/grpc.integration.test.js` використовує справжні JWT звичайного користувача і адміністратора. Перевіряються позитивні та негативні сценарії: відсутня metadata, неправильний або змінений токен, різні токени в metadata і тілі, обмеження ролей, існуючі та відсутні користувачі, некоректні ID.

Для запуску з `expense-service` необхідно передати через змінні середовища `TEST_USER_TOKEN` та `TEST_ADMIN_TOKEN`, отримані через `/login`, і встановити `USER_GRPC_ADDRESS=127.0.0.1:50051`. Реальні токени не записуються у вихідний код або README.

```bash
node --test tests/grpc.integration.test.js
```

## Тестування API у Bruno

Колекція: [bruno_collection](./bruno_collection). Використовується OpenCollection у форматі YAML. Копія `proto/auth.proto` в колекції ідентична серверному контракту.

| Папка | Кількість запитів | Призначення |
|---|---:|---|
| Healthcheck | 4 | Готовність обох сервісів |
| Auth | 10 | Реєстрація, вхід, помилки JWT |
| Users | 5 | Профілі та доступ до користувачів |
| Accounts | 9 | Створення рахунку, поповнення та контроль доступу |
| Categories | 6 | Персональні та глобальні категорії |
| Records | 27 | Витрати, фінансові операції та ролі |
| JSON-RPC | 37 | Single, Batch, notifications та помилки |
| gRPC | 8 | ValidateToken, CheckUser, RBAC |
| Cleanup | 8 | Очищення тестових ресурсів та перевірка балансу |
| **Разом** | **114** | **106 HTTP та 8 gRPC** |

### Змінні колекції

| Змінна | Значення |
|---|---|
| `userUrl` | http://127.0.0.1:8085 |
| `expenseUrl` | http://127.0.0.1:8086 |
| `grpcUrl` | grpc://127.0.0.1:50051 |
| `TEST_ADMIN_USERNAME` | Логін наявного адміністратора |
| `TEST_ADMIN_PASSWORD` | Його пароль |
| `BRUNO_TEST_SUFFIX` | Новий унікальний суфікс для кожного повного прогону |
| `BRUNO_TEST_PASSWORD` | Випадковий тестовий пароль |

Перші три змінні зберігаються в `opencollection.yml`. Решта передаються через середовище процесу або локальний `.env` у каталозі колекції. `bru.setVar` зберігає отримані ID та JWT як runtime variables між запитами.

### Запуск через Bruno GUI

1. Запустити обидва мікросервіси та підготувати адміністратора.
2. Відкрити каталог `lab_5/bruno_collection` через Open Collection.
3. Створити локальний `.env` із чотирма тестовими змінними та перезапустити Bruno. Файл ігнорується Git.
4. Виконувати папки Healthcheck, Auth, Users, Accounts, Categories, Records, JSON-RPC у зазначеному порядку.
5. Виконати вісім gRPC-запитів вручну, доки тестовий аудитор існує. Якщо потрібно, вибрати `proto/auth.proto` у налаштуваннях Protobuf.
6. Виконати Cleanup після gRPC. Повний HTTP Runner пропускає gRPC, а Cleanup видаляє аудитора. Тому не слід запускати перевірку його JWT після Cleanup без повторного створення, призначення ролі та входу.

Для кожного повного запуску потрібен новий суфікс, оскільки тестовий користувач із рахунком навмисно залишається. Колекція очищує створені витрати та категорії, видаляє аудитора, перевіряє відсутність витрат і кінцевий баланс 150. Тестовий рахунок не видаляється, оскільки відповідного API немає. Наявні користувачі та їхні фінансові ресурси не повинні змінюватися. У разі перерваного запуску необхідно перевірити залишені тестові дані перед новим прогоном.

### Запуск через Bruno CLI

З директорії `lab_5/bruno_collection`:

```bash
npx --yes --package @usebruno/cli@4.4.0 bru run Healthcheck -r --bail
```

Для повного HTTP-прогону необхідні актуальні облікові дані адміністратора та новий суфікс. Запуск усіх HTTP-папок в одному процесі CLI передбачено такою командою:

```bash
npx --yes --package @usebruno/cli@4.4.0 bru run Healthcheck Auth Users Accounts Categories Records JSON-RPC Cleanup -r --bail
```

Команда повного прогону змінює тестові дані; її не слід повторювати зі старим суфіксом. gRPC-папка у команді відсутня навмисно, оскільки gRPC перевіряється окремо. Локально підтверджено запуск Healthcheck через CLI, повний HTTP-прогін саме через CLI ще потребує підтвердження.

### Результати локального тестування

| Перевірка | Підтверджений результат |
|---|---:|
| Expense Service Unit Tests | 51/51 |
| Finance Integration Tests | 14/14 |
| gRPC Integration Tests | 17/17 |
| Bruno GUI HTTP Runner | 106/106 запитів |
| Bruno GUI gRPC (ручні виклики) | 8/8 очікуваних відповідей |
| Bruno CLI Healthcheck | 4/4 запити, 8/8 тести |
| Ізоляція БД за DNS та IP | 8/8 перевірок |

Останні локальні перевірки проведено 08.12.2026. Функціональна реалізація та колекція опубліковані, зокрема в коміті [`b34708c`](https://github.com/Mars-back/Backend/commit/b34708c5e634082b16fca290a5ada65eece8dc98). Показники різних наборів тестів не підсумовуються, оскільки частина перевірок дублюється.

| gRPC-запит Bruno | Очікувана та отримана відповідь |
|---|---|
| Validate User Token | 0 OK, is_valid: true, roles: [user] |
| Validate Auditor Token | 0 OK, is_valid: true, roles: [auditor] |
| Validate Without Metadata | 16 UNAUTHENTICATED |
| Validate Mismatched Token | 16 UNAUTHENTICATED |
| Check User as Admin | 0 OK, exists: true |
| Check Missing User as Admin | 0 OK, exists: false |
| Check User as Normal User | 7 PERMISSION_DENIED |
| Check User as Auditor | 7 PERMISSION_DENIED |

Після основного HTTP-прогону для двох останніх перевірок аудитора знадобилося повторно зареєструвати його, підвищити роль та отримати новий токен. Це особливість послідовності тестових запитів, а не помилка interceptor. Початковий HTTP-прогін завершився з відновленим балансом 150 та без витрат тестового користувача. Підтвердження повторного видалення аудитора після ручних gRPC-перевірок не зафіксовано.

## GitHub Actions

Для п'ятої лабораторної підготовлено окремий workflow `.github/workflows/lab_5-ci.yml`. Він має запускатися при push або pull request до main зі змінами у `lab_5/` чи файлі workflow, а також вручну.

Етапи підготовленого CI:

1. Checkout, налаштування Node.js 22 та встановлення залежностей обох сервісів через `npm ci`.
2. ESLint, модульні тести та перевірка Protobuf-контракту в обох сервісах.
3. Генерування випадкових тестових секретів і запуск Docker Compose з двома чистими БД.
4. Перевірка готовності сервісів та стану міграцій.
5. Створення тестового адміністратора, фінансові та gRPC Integration Tests.
6. Запуск 106 HTTP-запитів через Bruno CLI 4.4.0.
7. Перевірка кількості користувачів, рахунків, категорій, витрат та балансу.
8. Виведення логів при помилці та зупинка контейнерів.

Секрети тестового середовища генеруються під час job і маскуються у логах. Локальні `.env` не потрібні GitHub Actions. Станом на підготовку звіту workflow збережено локально; успішний запуск GitHub Actions для Lab 5 ще не підтверджено. [Історія запусків GitHub Actions](https://github.com/Mars-back/Backend/actions).

## Відповідність технічному завданню

| Критерій методичних вказівок | Макс. бали | Реалізація |
|---|---:|---|
| Мікросервісна декомпозиція | 25 | Два сервіси, два PostgreSQL, окремі мережі та volumes |
| gRPC та Protobuf | 25 | auth.proto, динамічні stubs, синхронні ValidateToken і CheckUser |
| gRPC Interceptors | 20 | Перевірка Bearer JWT, ролі та актуальної особи перед handler |
| JSON-RPC 2.0 | 20 | POST /rpc, Single, Batch, notifications та помилки |
| Bruno OpenCollection | 10 | 114 YAML-запитів для REST, JSON-RPC і gRPC |
| **Разом** | **100** | **Реалізовано всі п'ять критеріїв** |

Бали в таблиці є максимальними значеннями з методичних вказівок, а не виставленою оцінкою.

## Обмеження

- gRPC використовує незашифроване локальне з'єднання всередині Docker та на loopback хоста. Для виробничого середовища потрібні TLS, відповідна політика мережевого доступу та керування секретами.
- Між двома БД немає розподілених транзакцій або каскадного видалення. Видалення користувача не видаляє його рахунок і історію витрат автоматично. Перевірка існування перед фінансовою операцією не усуває всіх можливих міжсервісних конкурентних змін.
- Batch обробляється послідовно, не є атомарним пакетом. Refresh Token не реалізовано.
- `npm audit --omit=dev` виявив по п'ять записів середнього рівня в дереві залежностей `sequelize-cli` обох сервісів (glob, minimatch та залежні від них пакети). Високих і критичних записів не було. Примусове пониження версії CLI не застосовувалося через ризик несумісності міграцій.
- Bruno CLI 4.4.0 під час Healthcheck виводив попередження `toBrunoAuth failed: Unsupported auth type` та повідомлення npm про застарілі залежності; усі чотири Healthcheck-запити пройшли. Повна сумісність CLI з авторизованими запитами ще потребує підтвердження.
- Для GUI Runner gRPC виконується окремо до Cleanup. Після повного прогону залишається тестовий користувач із рахунком. Для повторного прогону потрібен новий суфікс.

## Висновок

У ході лабораторної роботи монолітний застосунок розділено на два автономні мікросервіси. Для кожного сервісу створено окрему базу PostgreSQL та незалежне сховище даних. Реалізовано міжсервісну взаємодію через gRPC та Protobuf, перехоплювач авторизації, перевірку JWT і ролей.

Збережено бізнес-логіку рахунків, поповнення балансу та списання коштів. Додано повернення коштів при видаленні витрати й ідемпотентне створення рахунку. У Expense Service реалізовано JSON-RPC 2.0 з підтримкою поодиноких, пакетних запитів і notifications. REST та JSON-RPC використовують спільні правила авторизації і фінансову логіку.

Оновлено Bruno OpenCollection, перевірено REST, JSON-RPC, gRPC та мережеву ізоляцію баз даних. Підготовлено автоматизацію тестування у GitHub Actions; результати повного CI необхідно підтвердити окремим запуском.
