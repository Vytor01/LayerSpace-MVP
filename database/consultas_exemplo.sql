-- Consultar todos os projetos e quantos layers cada projeto possui.
SELECT
    p.id_projeto,
    p.nome AS projeto,
    COUNT(l.id_layer) AS quantidade_layers
FROM projeto p
LEFT JOIN layer l ON l.id_projeto = p.id_projeto
GROUP BY p.id_projeto
ORDER BY p.data_atualizacao DESC;

-- Consultar propriedades e estado das referências de cada layer.
SELECT
    p.nome AS projeto,
    l.nome AS layer,
    l.world_x, l.world_y, l.world_z,
    l.editor_x, l.editor_y, l.editor_escala,
    l.world_definido, l.editor_definido,
    l.ref_world_x, l.ref_world_y, l.ref_world_z,
    l.ref_editor_x, l.ref_editor_y, l.ref_editor_escala
FROM layer l
INNER JOIN projeto p ON p.id_projeto = l.id_projeto
ORDER BY p.nome, l.world_z;

-- Contar o total de registros por tabela.
SELECT 'usuario' AS tabela, COUNT(*) AS registros FROM usuario
UNION ALL
SELECT 'projeto', COUNT(*) FROM projeto
UNION ALL
SELECT 'layer', COUNT(*) FROM layer;
