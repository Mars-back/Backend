# Лабораторна робота №2

## Тема

Проєктування базового RESTful API (In-Memory) та використання Bruno collection для його документування/тестування.

## Мета роботи

Спроєктувати RESTful API для системи обліку витрат із збереженням даних в оперативній пам'яті та підготувати колекцію запитів у форматі Bruno OpenCollection.

## Використані технології

- Node.js 22
- JavaScript
- Express.js 5
- npm
- Docker та Docker Compose
- ESLint 9
- GitHub Actions
- Bruno OpenCollection

## Структура проєкту

```text
lab_2/
├── .dockerignore
├── Dockerfile
├── docker-compose.yaml
├── eslint.config.mjs
├── package.json
├── package-lock.json
├── server.js
├── src/
│   ├── store.js
│   ├── middleware/
│   │   └── errorHandler.js
│   └── routes/
│       ├── users.js
│       ├── categories.js
│       └── records.js
└── README.md
```

Конфігурація CI знаходиться в корені репозиторію:

`.github/workflows/lab_2-ci.yml`

Колекція API-запитів знаходиться в директорії [bruno_collection](../bruno_collection).

## Модель даних

У застосунку реалізовано три сутності: User, Category та Record.

### User

| Поле | Тип | Опис |
|---|---|---|
| id | number | Ідентифікатор користувача |
| name | string | Ім'я користувача |

### Category

| Поле | Тип | Опис |
|---|---|---|
| id | number | Ідентифікатор категорії |
| name | string | Назва категорії |

### Record

| Поле | Тип | Опис |
|---|---|---|
| id | number | Ідентифікатор витрати |
| user_id | number | Ідентифікатор користувача |
| category_id | number | Ідентифікатор категорії |
| created_at | string (ISO 8601) | Дата та час створення |
| amount | number | Сума витрати |

Дані зберігаються в оперативній пам'яті застосунку у файлі `src/store.js`.

Для кожної сутності використовується окремий масив та лічильник ідентифікаторів.

Ідентифікатори генеруються автоматично. Після перезапуску застосунку всі дані очищаються.

## Реалізація REST API

Серверний застосунок реалізовано на JavaScript із використанням Node.js та Express.js.

Маршрути розділено на окремі модулі відповідно до сутностей системи.

### Users

| Метод | Маршрут | Призначення | HTTP-статус |
|---|---|---|---|
| GET | /users | Отримання всіх користувачів | 200 |
| GET | /user/:user_id | Отримання користувача за ID | 200 |
| POST | /user | Створення користувача | 201 |
| DELETE | /user/:user_id | Видалення користувача | 204 |

Приклад запиту POST /user:

```json
{
    "name": "Marian"
}
```

Приклад відповіді:

```json
{
    "id": 1,
    "name": "Marian"
}
```

### Categories

| Метод | Маршрут | Призначення | HTTP-статус |
|---|---|---|---|
| GET | /category | Отримання всіх категорій | 200 |
| POST | /category | Створення категорії | 201 |
| DELETE | /category/:category_id | Видалення категорії | 204 |

Приклад запиту POST /category:

```json
{
    "name": "Food"
}
```

Приклад відповіді:

```json
{
    "id": 1,
    "name": "Food"
}
```

### Records

| Метод | Маршрут | Призначення | HTTP-статус |
|---|---|---|---|
| POST | /record | Створення витрати | 201 |
| GET | /record/:record_id | Отримання витрати за ID | 200 |
| GET | /record?user_id=X&category_id=Y | Фільтрація витрат | 200 |
| DELETE | /record/:record_id | Видалення витрати | 204 |

Приклад запиту POST /record:

```json
{
    "user_id": 1,
    "category_id": 1,
    "amount": 250.50
}
```

Приклад відповіді:

```json
{
    "id": 1,
    "user_id": 1,
    "category_id": 1,
    "created_at": "2026-12-06T17:27:11.102Z",
    "amount": 250.5
}
```

Дата створення формується сервером у форматі ISO 8601 з використанням часового поясу UTC.

Перед створенням витрати перевіряється наявність користувача та категорії.

При видаленні користувача або категорії також видаляються пов'язані з ними витрати.

## Фільтрація витрат

Для отримання витрат за певними параметрами використовується маршрут GET /record.

Фільтрація за користувачем:

```http
GET /record?user_id=1
```

Фільтрація за категорією:

```http
GET /record?category_id=1
```

Комбінована фільтрація:

```http
GET /record?user_id=1&category_id=1
```

Якщо передано обидва параметри, повертаються записи, які відповідають обом умовам.

За відсутності відповідних записів повертається порожній масив зі статусом 200 OK.

## Валідація та обробка помилок

У застосунку реалізовано перевірку:

- Коректності ідентифікаторів.
- Наявності користувачів та категорій.
- Наявності імені користувача та назви категорії.
- Коректності суми витрати.
- Query-параметрів фільтрації.
- Формату JSON.

Запит GET /record без параметрів повертає статус 400 Bad Request.

```json
{
    "error": "invalid_request",
    "message": "At least one query parameter ('user_id' or 'category_id') is required for filtration"
}
```

Для неіснуючого запису повертається статус 404 Not Found.

```json
{
    "error": "not_found",
    "message": "Record not found"
}
```

Централізована обробка помилок реалізована у файлі `src/middleware/errorHandler.js`.

### HTTP-статуси

| Статус | Призначення |
|---|---|
| 200 OK | Успішне отримання даних |
| 201 Created | Успішне створення ресурсу |
| 204 No Content | Успішне видалення ресурсу |
| 400 Bad Request | Некоректний запит |
| 404 Not Found | Ресурс або маршрут не знайдено |
| 500 Internal Server Error | Внутрішня помилка сервера |

## Healthcheck API

Для перевірки працездатності застосунку використовується системний ендпоінт.

**Запит:** GET /healthz/live

**HTTP-статус:** 200 OK

Приклад відповіді:

```json
{
    "status": "alive",
    "timestamp": "2026-12-06T17:44:37.773Z"
}
```

## Запуск через Docker Compose

### Вимоги

- Git
- Docker
- Docker Compose

### Клонування репозиторію

```bash
git clone https://github.com/Mars-back/Backend.git
cd Backend/lab_2
```

### Збірка та запуск

```bash
docker compose up --build -d
```

### Перевірка контейнера

```bash
docker compose ps
docker compose logs api
```

Застосунок використовує порт 8080 усередині контейнера.

На локальному комп'ютері API доступне через порт 8082.

### Перевірка API

```bash
curl -i http://127.0.0.1:8082/healthz/live
curl -i http://127.0.0.1:8082/users
curl -i http://127.0.0.1:8082/category
```

У Windows PowerShell можна використовувати `curl.exe`.

### Зупинка контейнера

```bash
docker compose down
```

## Локальний запуск без Docker

Необхідно встановити Node.js 22 та npm.

Перед локальним запуском потрібно зупинити контейнер, щоб уникнути конфлікту порту 8082.

```bash
npm ci
npm start
```

Сервер доступний за адресою http://127.0.0.1:8082.

## Тестування API у Bruno

Для тестування API використовується Bruno OpenCollection.

Колекція збережена у форматі YAML у корені репозиторію.

[Bruno Collection](../bruno_collection)

### Структура колекції

```text
bruno_collection/
├── .gitignore
├── opencollection.yml
├── Healthcheck.yml
├── Users/
│   ├── folder.yml
│   ├── Create Users.yml
│   ├── Users.yml
│   └── Get User.yml
├── Categories/
│   ├── folder.yml
│   ├── Create Category.yml
│   └── Get Categories.yml
├── Records/
│   ├── folder.yml
│   ├── Create Record.yml
│   ├── Get Record.yml
│   ├── Filter by User.yml
│   ├── Filter by Category.yml
│   ├── Filter by User and Category.yml
│   ├── Filter without Parameters.yml
│   └── Delete Record.yml
└── Cleanup/
    ├── folder.yml
    ├── Delete Category.yml
    └── Delete User.yml
```

### Змінні колекції

| Змінна | Призначення |
|---|---|
| baseUrl | Базова адреса API |
| userId | Ідентифікатор створеного користувача |
| categoryId | Ідентифікатор створеної категорії |
| recordId | Ідентифікатор створеної витрати |

Значення baseUrl за замовчуванням:

```text
http://127.0.0.1:8082
```

Ідентифікатори зберігаються автоматично після створення відповідних ресурсів за допомогою Post Request Script.

### Запуск тестування

1. Запустити застосунок через Docker Compose або npm.
2. Відкрити Bruno.
3. Вибрати Open Collection.
4. Відкрити папку bruno_collection.
5. Перевірити значення baseUrl.
6. Запустити колекцію через Collection Runner в послідовному режимі.

### Автоматичні тести

Колекція містить 15 HTTP-запитів та 43 тестові перевірки.

Перевіряються HTTP-статуси, типи та значення полів відповідей, створення ресурсів, фільтрація витрат і обробка некоректних запитів.

Після завершення основного сценарію створені тестові ресурси видаляються.

Результат локального запуску Collection Runner:

| Показник | Кількість |
|---|---:|
| Запитів | 15 |
| Успішних | 15 |
| Невдалих | 0 |
| Пропущених | 0 |

Статус 400 у запиті Filter without Parameters є очікуваним результатом негативного тестування.

## Статичний аналіз коду

Для перевірки програмного коду використано ESLint.

```bash
npm ci
npm run lint
```

## Контейнеризація

Для створення Docker-образу використано базовий образ `node:22-bookworm-slim`.

Робочі залежності встановлюються за допомогою `npm ci --omit=dev`.

Застосунок запускається від імені користувача `node`.

Docker Compose забезпечує збірку образу, запуск контейнера та перенаправлення портів.

## GitHub Actions

![CI](https://github.com/Mars-back/Backend/actions/workflows/lab_2-ci.yml/badge.svg)

Для другої лабораторної роботи створено окремий CI workflow.

CI запускається автоматично після push у гілку main або створення pull request до цієї гілки при змінах у lab_2 або конфігурації її workflow.

Етапи автоматичної перевірки:

1. Завантаження репозиторію.
2. Налаштування Node.js.
3. Встановлення залежностей.
4. Перевірка коду ESLint.
5. Перевірка конфігурації Docker Compose.
6. Збірка та запуск Docker-контейнера.
7. Перевірка працездатності API.
8. Зупинка контейнера.

У GitHub Actions перевіряються маршрути /healthz/live та /users. Повна колекція запитів запускається окремо у Bruno.

[Результати автоматичних перевірок](https://github.com/Mars-back/Backend/actions/workflows/lab_2-ci.yml)

## Висновок

Під час виконання лабораторної роботи було реалізовано RESTful API для системи обліку витрат із збереженням даних в оперативній пам'яті.

Створено маршрути для роботи з користувачами, категоріями та витратами. Реалізовано валідацію даних, фільтрацію записів та обробку помилок.

Підготовлено колекцію Bruno OpenCollection з автоматичними тестами для перевірки API.

Налаштовано контейнеризацію застосунку, статичний аналіз коду та автоматичні перевірки через GitHub Actions.
