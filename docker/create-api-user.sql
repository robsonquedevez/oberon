-- Só para desenvolvimento. Em produção, crie o usuário da API com uma senha forte.
CREATE ROLE oberon_app NOLOGIN;
CREATE ROLE oberon_api LOGIN PASSWORD 'oberon_api' IN ROLE oberon_app;
