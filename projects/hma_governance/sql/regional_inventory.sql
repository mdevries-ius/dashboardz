WITH dimensions AS (
 SELECT lower(trim(ius_make_model)) AS model_key,
   max(lower(trim(ius_make))) AS make,
   max(regexp_replace(lower(trim(ius_model_series)), '^hyundai_', '')) AS model,
   max(trim(ius_srs_segment)) AS segment
 FROM ius_unity_prod.ius_datawarehouse.dimension_ius_makemodelsegments
 GROUP BY 1
 HAVING count(DISTINCT trim(ius_srs_segment))=1
   AND count(DISTINCT lower(trim(ius_model_series)))<=1
), base AS (
 SELECT cast(s.date_month AS STRING) AS month, s.sales_region_cd AS region_cd,
   d.make,d.model,d.segment,d.model_key,lower(trim(s.ius_make_model)) AS source_model,
   trim(s.ius_srs_segment) AS source_segment_audit,
   cast(s.avginventory AS DOUBLE) AS inventory
 FROM ius_unity_prod.sandbox.agent_cloudtheory s
 LEFT JOIN dimensions d ON lower(trim(s.ius_make_model))=d.model_key
 WHERE s.date_month BETWEEN DATE '2025-01-01' AND DATE '2026-11-01'
   AND s.sales_region_cd IN ('CE','EA','MA','MS','NH','SC','SO','WE')
), totals AS (
 SELECT month,region_cd,segment,sum(inventory) AS segment_inventory_units
 FROM base GROUP BY ALL
), models AS (
 SELECT month,region_cd,model,segment,sum(inventory) AS inventory_units
 FROM base WHERE make='hyundai' GROUP BY ALL
)
SELECT m.*,t.segment_inventory_units,
 m.inventory_units/nullif(t.segment_inventory_units,0) AS inventory_share,
 (SELECT count(*) FROM base WHERE (model_key IS NULL OR (make='hyundai' AND model IS NULL))
   AND (source_model LIKE 'hyundai_%' OR source_segment_audit IN (SELECT segment FROM dimensions WHERE make='hyundai'))
   AND abs(coalesce(inventory,0))>0) AS unresolved_rows
FROM models m JOIN totals t USING(month,region_cd,segment)
ORDER BY month,region_cd,model,segment
