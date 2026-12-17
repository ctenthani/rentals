// Forecast cash due, rather than spreading a cycle payment across its covered months.
export function anticipatedRent(row:any,month:string):number|null{
 if(row.is_active===false)return 0;
 const due=row.next_due_date;
 if(!due||!/^\d{4}-\d{2}$/.test(month))return null;
 const [y,m]=month.split('-').map(Number),[dy,dm]=due.split('-').map(Number);
 const offset=(y-dy)*12+m-dm;
 const raw=Number(row.months_in_advance);
 const cycle=Number.isFinite(raw)&&raw>=1?Math.floor(raw):1;
 if(offset<0||offset%cycle!==0)return 0;
 const rent=Math.max(0,Number(row.monthly_rent)||0);
 const credit=offset===0?Math.max(0,Number(row.partial_credit)||0):0;
 return Math.max(0,rent*cycle-credit);
}
