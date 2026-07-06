-- Migration: Support discount in appointment_financial_items
-- Created at: 2026-07-05

-- 1. Remove as constraints restritivas antigas
ALTER TABLE appointment_financial_items DROP CONSTRAINT IF EXISTS appointment_financial_items_item_type_check;
ALTER TABLE appointment_financial_items DROP CONSTRAINT IF EXISTS appointment_financial_items_unit_price_check;
ALTER TABLE appointment_financial_items DROP CONSTRAINT IF EXISTS appointment_financial_items_gross_amount_check;
ALTER TABLE appointment_financial_items DROP CONSTRAINT IF EXISTS appointment_financial_items_company_net_amount_check;
ALTER TABLE appointment_financial_items DROP CONSTRAINT IF EXISTS appointment_financial_items_quantity_check;

-- 2. Adiciona as novas constraints específicas para suportar desconto com valor negativo e quantidade 1
ALTER TABLE appointment_financial_items ADD CONSTRAINT appointment_financial_items_item_type_check 
    CHECK (item_type IN ('service', 'product', 'discount'));

ALTER TABLE appointment_financial_items ADD CONSTRAINT appointment_financial_items_unit_price_check 
    CHECK (
        (item_type IN ('service', 'product') AND unit_price >= 0)
        OR
        (item_type = 'discount' AND unit_price < 0)
    );

ALTER TABLE appointment_financial_items ADD CONSTRAINT appointment_financial_items_gross_amount_check 
    CHECK (
        (item_type IN ('service', 'product') AND gross_amount >= 0)
        OR
        (item_type = 'discount' AND gross_amount < 0)
    );

ALTER TABLE appointment_financial_items ADD CONSTRAINT appointment_financial_items_company_net_amount_check 
    CHECK (
        (item_type IN ('service', 'product') AND company_net_amount >= 0)
        OR
        (item_type = 'discount' AND company_net_amount < 0)
    );

ALTER TABLE appointment_financial_items ADD CONSTRAINT appointment_financial_items_quantity_check 
    CHECK (
        (item_type IN ('service', 'product') AND quantity > 0)
        OR
        (item_type = 'discount' AND quantity = 1)
    );
