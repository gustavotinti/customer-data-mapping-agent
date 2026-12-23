// The target schema every customer's data must land in. Each field declares
// how to normalize raw values and what counts as valid.

export type FieldType = 'string' | 'email' | 'phone' | 'date' | 'money' | 'enum';

export interface Field {
  name: string;
  type: FieldType;
  required: boolean;
  /** Header names seen in real exports; the first signal for mapping. */
  aliases: string[];
  values?: string[];
  description: string;
}

export const CUSTOMER_SCHEMA: Field[] = [
  { name: 'external_id', type: 'string', required: true, aliases: ['id', 'customer id', 'client id', 'cod cliente', 'codigo', 'account number'], description: 'Stable id in the source system' },
  { name: 'full_name', type: 'string', required: true, aliases: ['name', 'customer name', 'nome', 'nome completo', 'client'], description: 'Person or company name' },
  { name: 'email', type: 'email', required: true, aliases: ['email', 'e-mail', 'mail', 'email address', 'contato email'], description: 'Primary email' },
  { name: 'phone', type: 'phone', required: false, aliases: ['phone', 'telefone', 'tel', 'mobile', 'celular', 'whatsapp'], description: 'Phone in E.164' },
  { name: 'signup_date', type: 'date', required: false, aliases: ['created', 'created at', 'signup', 'data cadastro', 'since', 'registration date'], description: 'ISO date YYYY-MM-DD' },
  { name: 'mrr', type: 'money', required: false, aliases: ['mrr', 'monthly revenue', 'plan value', 'valor mensal', 'mensalidade'], description: 'Monthly recurring revenue in cents' },
  { name: 'plan', type: 'enum', required: false, aliases: ['plan', 'tier', 'plano', 'subscription'], values: ['free', 'pro', 'business', 'enterprise'], description: 'Plan tier' },
];
