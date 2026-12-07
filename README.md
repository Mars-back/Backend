# Технології розроблення серверних компонентів

КПІ ім. Ігоря Сікорського, 2026

**Виконав:** Місюрко Мар'ян  
**Група:** ІО-44

## Лабораторні роботи

| № | Лабораторна робота | Посилання |
|---|---|---|
| 1 | Налаштування середовища, Docker Compose, Healthcheck API та CI | [lab_1](./lab_1) |
| 2 | Проєктування RESTful API (In-Memory) та тестування API у Bruno | [lab_2](./lab_2) |
| 3 | Лабораторна робота №3 | — |
| 4 | Лабораторна робота №4 | — |
| 5 | Лабораторна робота №5 | — |

## Використані технології

- JavaScript
- Node.js
- Express.js
- Docker
- Docker Compose
- ESLint
- GitHub Actions
- Bruno OpenCollection

## Запуск лабораторної роботи №1

Необхідно встановити Git, Docker та Docker Compose.

```bash
git clone https://github.com/Mars-back/Backend.git
cd Backend/lab_1
docker compose up --build -d
```

Перевірка API:

- http://127.0.0.1:8081/healthz/live
- http://127.0.0.1:8081/healthz/ready

Зупинка застосунку:

```bash
docker compose down
```

Детальна документація: [Лабораторна робота №1](./lab_1/README.md).

## Запуск лабораторної роботи №2

```bash
git clone https://github.com/Mars-back/Backend.git
cd Backend/lab_2
docker compose up --build -d
```

Якщо репозиторій уже клоновано, повторно виконувати git clone не потрібно.

API доступне за адресою:

http://127.0.0.1:8082

Перевірка API:

- http://127.0.0.1:8082/healthz/live
- http://127.0.0.1:8082/users
- http://127.0.0.1:8082/category

Для тестування API використовується Bruno OpenCollection.

Колекція запитів: [bruno_collection](./lab_2/bruno_collection).

Зупинка застосунку:

```bash
docker compose down
```

Детальна документація: [Лабораторна робота №2](./lab_2/README.md).
