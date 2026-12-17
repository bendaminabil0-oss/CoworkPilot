export async function indicators(one, w, from, to) {
  const row = await one(
    `with bounds as(select coalesce($2::date,'1900-01-01'::date)::timestamp at time zone 'Africa/Casablanca' a,(coalesce($3::date,'2999-01-01'::date)+1)::timestamp at time zone 'Africa/Casablanca' b),
 invoices as(select s.id,(select coalesce(sum(l.qty*l.unit_price),0) from lines l where l.workspace_id=$1 and l.sale_id=s.id)
 -(select coalesce(sum(c.amount),0) from credits c join lines l on(c.workspace_id,c.line_id)=(l.workspace_id,l.id) where c.workspace_id=$1 and l.sale_id=s.id and c.issued<b)
 -(select coalesce(sum(p.amount),0) from payments p where p.workspace_id=$1 and p.sale_id=s.id and p.happened<b) due from sales s,bounds where s.workspace_id=$1 and s.sold_at<b)
 select (select coalesce(sum(amount),0) from payments,bounds where workspace_id=$1 and happened>=a and happened<b) income,
 (select coalesce(sum(amount),0) from expenses,bounds where workspace_id=$1 and paid_at>=a and paid_at<b) expenses,
 (select coalesce(sum(greatest(due,0)),0) from invoices) due,
 (select count(*) from visits,bounds where workspace_id=$1 and entered>=a and entered<b) visits,
 (select count(*) from visits where workspace_id=$1 and exited is null) present,
 (select count(*) from passes p join plans f on(p.workspace_id,p.plan_id)=(f.workspace_id,f.id),bounds where p.workspace_id=$1 and f.kind='mensuel' and p.state='enabled' and p.starts >= (a at time zone 'Africa/Casablanca')::date and p.starts<(b at time zone 'Africa/Casablanca')::date and exists(select 1 from passes old join plans g on(old.workspace_id,old.plan_id)=(g.workspace_id,g.id) where old.workspace_id=p.workspace_id and old.member_id=p.member_id and old.starts<p.starts and g.kind='mensuel')) renewals,
 (select coalesce(sum(extract(epoch from least(ends,b)-greatest(starts,a))/3600),0) from bookings,bounds where workspace_id=$1 and state in('confirmed','completed') and starts<b and ends>a) room_hours, (select (count(*) * extract(epoch from b-a)/3600) from rooms where workspace_id=$1) offered_hours from bounds`,
    w,
    from || null,
    to || null,
  );
  return row;
}
