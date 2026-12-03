# Лабораторна робота №1

## Тема

Налаштування середовища, Docker Compose, Healthcheck API,
керування залежностями та GitHub Actions CI.

## Мета роботи

Налаштувати середовище серверної розробки, створити
вебзастосунок із системними ендпоінтами перевірки
працездатності, реалізувати контейнеризацію та
автоматичну перевірку програмного коду.

## Використані технології

- Node.js 22
- JavaScript
- Express.js 5
- npm
- Docker та Docker Compose
- ESLint 9
- GitHub Actions

## Структура проєкту

```text
lab_1/
├── .dockerignore
├── Dockerfile
├── docker-compose.yaml
├── eslint.config.mjs
├── package.json
├── package-lock.json
├── server.js
└── README.md
```

Конфігурація CI знаходиться в корені репозиторію:
`.github/workflows/ci.yml`.

## Реалізація Healthcheck API

Серверний застосунок реалізовано на JavaScript
із використанням Node.js та Express.js.

Створено два ендпоінти перевірки стану застосунку.

### Liveness

Перевіряє, чи працює процес застосунку.

**Запит:** GET /healthz/live

**HTTP-статус:** 200 OK

Приклад відповіді:

```json
{
    "status": "alive",
    "timestamp": "2026-12-03T23:20:18.267Z"
}
```

### Readiness

Перевіряє готовність застосунку до обробки запитів.

**Запит:** GET /healthz/ready

**HTTP-статус:** 200 OK

Приклад відповіді:

```json
{
    "status": "ready",
    "database": "not_connected_yet",
    "timestamp": "2026-12-03T23:20:18.267Z"
}
```

На цьому етапі підключення до бази даних відсутнє.
Час у відповідях формується динамічно у форматі
ISO 8601 з використанням часового поясу UTC.

## Запуск через Docker Compose

### Вимоги

- Git
- Docker
- Docker Compose

### Клонування репозиторію

```bash
git clone https://github.com/Mars-back/Backend.git
cd Backend/lab_1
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
На локальному комп'ютері API доступне через порт 8081.

### Перевірка API

```bash
curl -i http://127.0.0.1:8081/healthz/live
curl -i http://127.0.0.1:8081/healthz/ready
```

У Windows PowerShell можна використовувати `curl.exe`.

### Зупинка контейнера

```bash
docker compose down
```

## Локальний запуск без Docker

Необхідно встановити Node.js 22 та npm.

Перед локальним запуском потрібно зупинити контейнер,
щоб уникнути конфлікту порту 8081.

```bash
npm ci
npm start
```

Сервер доступний за адресою http://localhost:8081.

## Статичний аналіз коду

Для перевірки програмного коду використано ESLint.

```bash
npm ci
npm run lint
```

## Контейнеризація

Для створення Docker-образу використано
мінімалізований базовий образ `node:22-bookworm-slim`.

Залежності встановлюються за допомогою `npm ci --omit=dev`.
Застосунок запускається від імені користувача `node`.

Docker Compose забезпечує збірку образу, запуск
контейнера та перенаправлення портів.

## GitHub Actions

![CI](https://github.com/Mars-back/Backend/actions/workflows/ci.yml/badge.svg)

CI запускається автоматично після push у гілку main
або створення pull request до цієї гілки.

Етапи автоматичної перевірки:

1. Завантаження репозиторію.
2. Налаштування Node.js.
3. Встановлення залежностей.
4. Перевірка коду ESLint.
5. Збірка Docker-образу.
6. Перевірка конфігурації Docker Compose.

[Результати автоматичних перевірок](https://github.com/Mars-back/Backend/actions)

## Висновок

Під час виконання лабораторної роботи було налаштовано
середовище серверної розробки та створено вебзастосунок
із двома ендпоінтами перевірки стану.

Реалізовано контейнеризацію застосунку, керування
залежностями через npm та автоматичний статичний
аналіз коду.

Налаштовано GitHub Actions для автоматичної перевірки
коду, збірки Docker-образу та перевірки конфігурації
Docker Compose.
