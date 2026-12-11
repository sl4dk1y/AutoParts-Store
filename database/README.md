# Исходная база данных магазина автозапчастей

Источник: отчет «Лаб 2 выполнено.docx», лабораторная работа №2 прошлого семестра. Четыре таблицы, 19 исходных записей. Каждый студент разворачивает собственную копию MySQL. SQLite текущего приложения эти файлы не заменяют автоматически.

## Установка

Из корня репозитория, при запущенном MySQL Server:

```bash
mysql --default-character-set=utf8mb4 -u root -p < database/schema.sql
mysql --default-character-set=utf8mb4 -u root -p < database/seed.sql
```

В MySQL Workbench можно открыть и выполнить эти файлы последовательно. Наполнение выполнять только один раз на пустой схеме; явные первичные ключи предотвращают повторную вставку тех же ID. Не запускать на существующей несовместимой схеме. Скрипты не удаляют базу данных. Для приложения создать отдельного локального пользователя с необходимыми правами, не хранить пароли в Git.

## Проверка

```sql
USE details_store;
SHOW TABLES;
SELECT 'provider' AS table_name, COUNT(*) AS row_count FROM provider
UNION ALL SELECT 'items', COUNT(*) FROM items
UNION ALL SELECT 'deliveries', COUNT(*) FROM deliveries
UNION ALL SELECT 'price_history', COUNT(*) FROM price_history;
```

Ожидаемые количества: 4, 5, 5, 5 соответственно. Связи: provider 1:N deliveries; items 1:N deliveries; items 1:N price_history.

## Отличия от отчета

Исправлены имя price_history, тип внешнего ключа ph_item_ID (INTEGER вместо VARCHAR), лишняя запятая в DDL. Сохранены исходные имена p_adress и i_name_ID. Дата третьей поставки в отчете повреждена; 2025-10-05 принято как предположение и требует подтверждения. Добавлены utf8mb4, InnoDB, явные ID и транзакция наполнения. Дополнительные таблицы и данные не добавлены. SQL извлечен из отчета и проверен статически; запуск на MySQL не выполнен.
