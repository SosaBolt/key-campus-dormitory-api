# REST API системы управления общежитием

Курсовой проект ПМ4: веб-интерфейс и REST API на Node.js ES Modules, Express 5, Prisma ORM 6 и PostgreSQL. Администратор управляет комнатами и заселениями; проживающий просматривает свои записи и создаёт заявки на бытовое обслуживание. Интерфейс: `http://localhost:3000/`; API health-check: `http://localhost:3000/health`.

## Модель и ER-диаграмма

```mermaid
erDiagram
 User ||--o{ Stay : resides
 Room ||--o{ Stay : contains
 User ||--o{ MaintenanceRequest : creates
 Stay o|--o{ MaintenanceRequest : concerns
 User {
  UUID id PK
  string email UK
  string fullName
  string passwordHash
  enum role
 }
 Room {
  UUID id PK
  string number UK
  int floor
  int beds
  string building
 }
 Stay {
  UUID id PK
  UUID userId FK
  UUID roomId FK
  datetime startsAt
  datetime endsAt
  enum status
 }
 MaintenanceRequest {
  UUID id PK
  UUID userId FK
  UUID stayId FK
  string title
  string description
  enum status
  enum priority
 }
```

User — учётная запись; Room — помещение; Stay — период проживания пользователя в комнате; MaintenanceRequest — обращение. `email` и `number` уникальны. Внешние ключи Stay→User/Room и Request→User/Stay сохраняют целостность. Prisma `include/select` возвращает связанные сведения о комнате и жильцах.

## Установка и запуск

Нужны Node.js 22.11+ и PostgreSQL 15+. Создайте базу `dormitory_api`; скопируйте `.env.example` в `.env`; заполните URL БД, случайный `JWT_SECRET` длиной не менее 32 символов и пароль администратора не менее 12 символов. Не публикуйте `.env`.

```sh
npm install
npm run db:generate
npm run db:migrate -- --name init
npm run db:seed
npm run dev
```

API: `http://localhost:3000`, проверка `GET /health`. Seed идемпотентно создаёт администратора из SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD и демонстрационные комнаты. Для production используйте собственные секреты и TLS.

## Веб-интерфейс

После `npm run dev` откройте `http://localhost:3000/`. Команда запуска обновляет Prisma Client и применяет ожидающие миграции. Веб-интерфейс называется «Key Campus». Жилец может смотреть аналитику загрузки корпусов, карту этажей, искать и фильтровать комнаты, видеть историю собственного проживания, получать уведомления о срочных заявках и отправлять обращения. Администратор дополнительно ищет жильцов с их заселениями и заявками, видит журнал действий, добавляет комнаты, заселяет/выселяет жильцов и меняет статусы заявок. Статический клиент находится в `client/` и обращается к тому же REST API.

## Общие правила API

Защищённые запросы требуют `Authorization: Bearer <accessToken>` и `Content-Type: application/json` для JSON-тел. Успех возвращается как `{ "data": ... }`; ошибка — `{ "error": { "message": "...", "details": [...] } }`. Удаление возвращает `204` без тела. Пароли хешируются Argon2id; JWT подписывается HS256. Публичная регистрация всегда создаёт `user`; passwordHash никогда не попадает в ответы. Для владельца используется только `req.user.id` из проверенного JWT.

## Каталог endpoints

Обозначения: G — гость; U — user; A — admin. UUID в URL указывается вместо `:id`. Параметров query нет. Поля тела строго валидируются; неизвестные поля дают 400.

| Метод и URL | Назначение / доступ | Тело запроса | Ответ |
|---|---|---|---|
| POST `/api/auth/register` | Регистрация, G | `{"email":"resident@example.com","fullName":"Иван Иванов","password":"ResidentPass123"}` | 201: `data.user` (id,email,fullName,role), `accessToken`, `tokenType`, `expiresIn`; 400,409 |
| POST `/api/auth/login` | Вход, G | `{"email":"resident@example.com","password":"ResidentPass123"}` | 200: тот же token envelope; 400,401 |
| GET `/api/auth/me` | Профиль текущего субъекта, U/A; Bearer | нет | 200: `data` профиля без passwordHash; 401,404 |
| GET `/api/auth/users` | Список пользователей для формы заселения, A; Bearer | нет | 200: `data[]` с id, email, fullName и role; 401,403 |
| GET `/api/audit` | Последние 100 действий администратора, A; Bearer | нет | 200: `data[]` с действием и автором; 401,403 |
| GET `/api/rooms` | Список комнат и активных жильцов, U/A; Bearer | нет | 200: `data[]`; 401 |
| GET `/api/rooms/:id` | Комната со связанными жильцами, U/A; Bearer | UUID path | 200: `data` комнаты; 401,404 |
| POST `/api/rooms` | Создать комнату, A; Bearer | `{"number":"103","floor":1,"beds":2,"building":"Корпус А","description":"Рядом с лестницей"}` | 201: `data` комнаты; 400,401,403,409 |
| PATCH `/api/rooms/:id` | Изменить поля комнаты, A; Bearer | например `{"beds":3}` | 200: `data` комнаты; 400,401,403,404,409 |
| DELETE `/api/rooms/:id` | Удалить комнату, A; Bearer | UUID path | 204; 401,403,404,400 при зависимостях |
| GET `/api/stays` | Список заселений: свои для U, все для A; Bearer | нет | 200: `data[]` с room и user; 401 |
| GET `/api/stays/:id` | Одна запись, владелец/A; Bearer | UUID path | 200: `data`; 401,403,404 |
| POST `/api/stays` | Создать заселение, A; Bearer | `{"userId":"<user-uuid>","roomId":"<room-uuid>","startsAt":"2026-09-01T00:00:00.000Z","endsAt":null}` | 201: `data` с room/user; 400,401,403,404,409 |
| PATCH `/api/stays/:id` | Изменить запись, A; Bearer | например `{"status":"COMPLETED"}` | 200: `data`; 400,401,403,404,409 |
| DELETE `/api/stays/:id` | Удалить заселение; admin; Bearer | UUID path | 204; 401,403,404,400 при зависимостях |
| GET `/api/requests` | Список заявок: свои для U, все для A; Bearer | нет | 200: `data[]` с user/stay; 401 |
| GET `/api/requests/:id` | Заявка, владелец/A; Bearer | UUID path | 200: `data`; 401,403,404 |
| POST `/api/requests` | Создать обращение, U/A; Bearer | `{"stayId":"<own-stay-uuid>","title":"Не работает свет","description":"В комнате не включается потолочный светильник.","priority":"NORMAL"}` | 201: `data`; userId задаёт сервер; 400,401 |
| PATCH `/api/requests/:id` | User редактирует текст/приоритет; A все поля; Bearer | `{"status":"IN_PROGRESS","adminNote":"Мастер назначен"}` (A) | 200: `data`; 400,401,403,404 |
| DELETE `/api/requests/:id` | Удалить заявку, A; Bearer | UUID path | 204; 401,403,404 |

### Примеры ответов

Регистрация и вход возвращают `{"data":{"user":{"id":"<uuid>","email":"resident@example.com","fullName":"Иван Иванов","role":"user"},"accessToken":"<JWT>","tokenType":"Bearer","expiresIn":"1h"}}`. `GET /api/rooms` возвращает массив комнат с `stays`; `GET /api/stays/:id` включает выбранные поля пользователя и комнаты. Токен в документации условный, действительный секрет не приводится.

## Матрица ролей

| Возможность | guest | user | admin |
|---|---:|---:|---:|
| Регистрация и вход | Да | Да | Да |
| Чтение комнат | Нет | Да | Да |
| Изменение комнат | Нет | Нет | Да |
| Чтение заселений | Нет | Свои | Все |
| Создание/изменение заселений | Нет | Нет | Да |
| Чтение и создание заявок | Нет | Свои | Все |
| Обновление заявки | Нет | Текст/приоритет своей | Все поля |
| Удаление заявки | Нет | Нет | Да |

## Проверки для демонстрации

1. Регистрация: 201; показать, что passwordHash отсутствует. Передача role=admin отклоняется с 400.
2. Повтор email: 409. Неверный пароль: 401.
3. `/api/auth/me` без JWT: 401; с токеном: 200.
4. User создаёт комнату: 403; admin создаёт: 201.
5. Admin создаёт заселение: 201; user видит только своё.
6. Чтение чужого stay/request: 403.
7. Заявка к своему активному заселению: 201; чужое/неактивное: 400.
8. Заполнить комнату и попробовать лишнее заселение: 409.
9. Неизвестный UUID: 404; ошибочный тип JSON: 400.
10. Admin меняет статус заявки, затем выполняет PATCH/DELETE; зависимая комната не удаляется из-за FK.

## Архитектура и GitHub

`client/` содержит браузерный интерфейс. Поток API: `src/routes → controllers → services → Prisma → PostgreSQL`; middleware отдельно проверяет JWT, роль, входные схемы и ошибки. `prisma/schema.prisma` — источник модели, `prisma/seed.js` — демонстрационные данные. Перед публикацией проверьте `git status`: `.env`, токены и `node_modules` исключены `.gitignore`. Разместите ER-модель в этом README и приложите `docs/access-matrix.md`.



## Материалы курсовой работы

- [Пояснительная записка](docs/Отчет_по_разработке_REST_API_системы_управления_общежитием.docx)
- [Презентация к защите](docs/Key_Campus_Защита_ПМ4.pptx)

Титульный лист заполнен: Чкал Еркарасай, группа 13 ТИС. Имя преподавателя оставлено для самостоятельного заполнения.

### Скриншоты интерфейса

В презентации использованы реальные экраны запущенного приложения. Исходные снимки также приложены отдельно:

- Обзор и аналитика: `docs/screenshots/01-overview.jpg`
- Карта этажей, комнаты и активные проживания: `docs/screenshots/02-floor-map-rooms-stays.jpg`
- Заявки и инструменты администратора: `docs/screenshots/03-service-requests-crop.jpg`
- Заселение и выселение: `docs/screenshots/04-stays-and-eviction-crop.jpg`


