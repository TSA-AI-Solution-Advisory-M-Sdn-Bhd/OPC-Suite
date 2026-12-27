import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser, unauthorized } from '@/lib/api/auth'

export async function GET(request: NextRequest) {
  const { supabase, user } = await getAuthUser()
  if (!user) return unauthorized()

  const { searchParams } = new URL(request.url)
  const country = searchParams.get('country')

  let query = supabase
    .from('tax_rates')
    .select('*')
    .eq('user_id', user.id)
    .eq('is_active', true)
    .order('country_code')
    .order('code')

  if (country) query = query.eq('country_code', country)

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthUser()
  if (!user) return unauthorized()

  const body = await request.json()
  const { data, error } = await supabase
    .from('tax_rates')
    .insert({ ...body, user_id: user.id })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}

export async function PUT(request: NextRequest) {
  const { supabase, user } = await getAuthUser()
  if (!user) return unauthorized()

  // Seed default rates for a country
  const { country_code } = await request.json()
  const defaults = getDefaultRates(country_code, user.id)

  if (!defaults.length) return NextResponse.json({ error: 'No defaults for this country' }, { status: 400 })

  const { data, error } = await supabase
    .from('tax_rates')
    .upsert(defaults, { onConflict: 'user_id,country_code,code' })
    .select()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

type TaxRate = { user_id: string; country_code: string; tax_type: string; code: string; name: string; rate: number; applies_to: string }

function getDefaultRates(countryCode: string, userId: string): TaxRate[] {
  const r = (cc: string, type: string, code: string, name: string, rate: number, applies: string): TaxRate =>
    ({ user_id: userId, country_code: cc, tax_type: type, code, name, rate, applies_to: applies })

  const map: Record<string, TaxRate[]> = {
    MY: [
      r('MY','SST','SR','Service Tax Standard',8,'sales'), r('MY','SST','S5','Service Tax 5%',5,'sales'),
      r('MY','SST','TX','Sales Tax 10%',10,'sales'), r('MY','SST','TX5','Sales Tax 5%',5,'sales'),
      r('MY','SST','ZR','Zero Rated',0,'both'), r('MY','SST','ES','Exempt Supply',0,'both'), r('MY','SST','OS','Out of Scope',0,'both'),
    ],
    SG: [
      r('SG','GST','SR','Standard Rated (9%)',9,'both'), r('SG','GST','ZR','Zero Rated',0,'both'),
      r('SG','GST','ES','Exempt Supply',0,'both'), r('SG','GST','OS','Out of Scope',0,'both'),
    ],
    ID: [
      r('ID','PPN','TX11','PPN 11%',11,'both'), r('ID','PPN','ZR','Zero Rated',0,'both'),
    ],
    TH: [
      r('TH','VAT','SR7','VAT 7%',7,'both'), r('TH','VAT','ZR','Zero Rated',0,'both'), r('TH','VAT','ES','Exempt',0,'both'),
    ],
    US: [
      r('US','SALES_TAX','SR','State Sales Tax (varies)',0,'sales'), r('US','SALES_TAX','EX','Exempt',0,'both'),
    ],
    GB: [
      r('GB','VAT','SR20','Standard Rate (20%)',20,'both'), r('GB','VAT','RR5','Reduced Rate (5%)',5,'both'),
      r('GB','VAT','ZR','Zero Rated',0,'both'), r('GB','VAT','ES','Exempt',0,'both'), r('GB','VAT','OS','Outside Scope',0,'both'),
    ],
    AU: [
      r('AU','GST','SR10','GST (10%)',10,'both'), r('AU','GST','FRE','GST-Free',0,'both'),
      r('AU','GST','INP','Input Taxed',0,'both'), r('AU','GST','OS','Out of Scope',0,'both'),
    ],
    IN: [
      r('IN','GST','SR18','GST 18%',18,'both'), r('IN','GST','SR12','GST 12%',12,'both'),
      r('IN','GST','SR5','GST 5%',5,'both'), r('IN','GST','SR28','GST 28%',28,'both'),
      r('IN','GST','ZR','Zero Rated',0,'both'), r('IN','GST','ES','Exempt',0,'both'),
    ],
    DE: [
      r('DE','UST','SR19','Umsatzsteuer (19%)',19,'both'), r('DE','UST','RR7','Ermäßigter Satz (7%)',7,'both'),
      r('DE','UST','ES','Steuerfrei',0,'both'),
    ],
    JP: [
      r('JP','CT','SR10','消費税 (10%)',10,'both'), r('JP','CT','RR8','軽減税率 (8%)',8,'both'),
      r('JP','CT','ES','非課税',0,'both'),
    ],
    AE: [
      r('AE','VAT','SR5','VAT (5%)',5,'both'), r('AE','VAT','ZR','Zero Rated',0,'both'), r('AE','VAT','ES','Exempt',0,'both'),
    ],
    SA: [
      r('SA','VAT','SR15','VAT (15%)',15,'both'), r('SA','VAT','ZR','Zero Rated',0,'both'), r('SA','VAT','ES','Exempt',0,'both'),
    ],
    PH: [
      r('PH','VAT','SR12','VAT (12%)',12,'both'), r('PH','VAT','ZR','Zero Rated',0,'both'),
      r('PH','VAT','PT','Percentage Tax (3%)',3,'sales'),
    ],
    VN: [
      r('VN','VAT','SR10','VAT (10%)',10,'both'), r('VN','VAT','SR5','VAT (5%)',5,'both'), r('VN','VAT','ZR','Zero Rated',0,'both'),
    ],
    KR: [
      r('KR','VAT','SR10','부가가치세 (10%)',10,'both'), r('KR','VAT','ZR','영세율',0,'both'), r('KR','VAT','ES','면세',0,'both'),
    ],
  }

  return map[countryCode] ?? []
}
