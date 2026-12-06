import assert from 'node:assert/strict';
import test from 'node:test';
import {analysePhone,reportReading,reportSupplement,reportSupplements,consultationDomain,render,modules,copyRegressionPhones,buildTypeRadar,makeTypeShareData,classifyNumberGroup,compositionReading,PAIR_LOOKUP,PAIR_VOICES} from './report-harness.mjs';

const {selectReportFocus,TYPE_IDENTITIES,focusHook,freshDetails}=modules['./report-focus'];
const samples=['18520283007','17637056891','18945092756','13145924272','14704851410','18466196666','15207558336','15342204620','18318002959','18318002957'];
const ages=[20,30,42,57,72];
const block=(html,id)=>html.split(`id="report-${id}"`)[1].split('</section>')[0];

test('extra detail is drawn from a real group facet or adjacent transition and never duplicates its main example',()=>{
  let count=0;
  for(const phone of copyRegressionPhones){
    const a=analysePhone(phone),before=JSON.stringify(a),focus=selectReportFocus(a);
    for(const domain of ['work','money','relationship']){
      const extra=reportSupplement(a,domain,30);
      if(!extra)continue;
      count++;
      const source=a[domain].ordered.find(e=>e.group.raw===extra.pattern && e.group.index===extra.index && e.group.endIndex===extra.endIndex);
      const transition=a[domain].ordered.some(e=>e.supplements?.some(t=>t.pattern===extra.pattern&&t.index===extra.index));
      assert.ok(source||transition);
      if(source&&extra.index===focus.anchor.group.index&&extra.endIndex===focus.anchor.group.endIndex)assert.ok(extra.facetPattern&&source.matches.some(m=>m.basePair===extra.facetPattern));
      assert.equal(a.phone.slice(extra.index,extra.endIndex+1),extra.pattern);
      assert.notEqual(extra.example,reportReading(a,domain,30).example);
      assert.equal(JSON.stringify(extra),JSON.stringify(reportSupplement(a,domain,30)));
    }
    assert.equal(JSON.stringify(a),before);
  }
  assert.ok(count>20);
  assert.equal(reportSupplement(analysePhone('18511111111'),'work',30),undefined);
});

test('character cards have real explanations and the type gallery is removed',()=>{
  for(const phone of samples){
    const html=render(phone),character=block(html,'character');
    assert.doesNotMatch(html,/看看还有哪些类型|class="type-gallery"/);
    const articles=[...character.matchAll(/<article[^>]*>([\s\S]*?)<\/article>/g)].map(m=>m[1]);
    assert.equal(articles.length,2);
    assert.ok(articles.every(article=>article.includes('<p>')),phone);
    assert.notEqual(articles[0],articles[1]);
    assert.match(html,/一句话看懂这份画像/);
  }
});

test('specific examples do not replace helpful or quiet cases with generic lending or failure stories',()=>{
  const {specificEverydayScene}=modules['./report-conversation'];
  const group=raw=>({raw,index:3,endIndex:raw.length+2,...classifyNumberGroup(raw,PAIR_LOOKUP)});
  assert.match(specificEverydayScene(group('856'),'money',30),/多花时间/);
  assert.doesNotMatch(specificEverydayScene(group('856'),'money',30),/借|还款/);
  assert.match(specificEverydayScene(group('145'),'work',30),/有事没事也会来往/);
  assert.match(specificEverydayScene(group('82'),'work',30),/省了不少事/);
  assert.match(specificEverydayScene(group('959'),'relationship',30),/玩笑试探/);
  assert.equal(specificEverydayScene(group('8002'),'work',30),undefined);
  const {modifierAgeScene}=modules['./report-scenes'];
  assert.match(modifierAgeScene('liusha','empty','work',72),/配合|改/);
  assert.doesNotMatch(modifierAgeScene('liusha','empty','work',72),/学新功能|开头很认真/);
  assert.match(modifierAgeScene('huohai','empty','work',30),/谁负责/);
  assert.match(modifierAgeScene('tianyi','empty','work',30),/取个包裹.*退一件货.*自己的事还没办/);
});

test('consultation continues the actual focus reading instead of a service catalogue',()=>{
  for(const phone of samples)for(const age of [20,30,72]){
    const html=render(phone,age),cta=block(html,'decision');
    const a=analysePhone(phone),reading=reportReading(a,consultationDomain(a),age);
    assert.ok(cta.includes(reading.lead),phone);
    assert.match(cta,/结合你的八字，这一点怎么看/);
    assert.match(cta,/八字/);assert.match(cta,/从传统命理的角度/);
    assert.match(cta,/本页还没有排盘/);assert.match(cta,/候选号码/);
    assert.doesNotMatch(cta,/怎么开口|不让彼此一直猜|心理咨询|已经排盘|换号就能/);
    assert.doesNotMatch(cta,/一对一，可以继续看什么|consultation-offer|<ul>/);
    assert.doesNotMatch(cta,/孩子|子女|仅剩|限时|原价|保准|马上转运|一定能|解锁|付款/);
    assert.equal((html.match(/href="#wechat"/g)||[]).length,1);
    assert.equal(cta,block(render(phone,age),'decision'));
  }
  const young=modules['./report-conversation'].consultationFocus('tianyi',20);
  assert.doesNotMatch(young.title,/挣钱|收入/);
});

test('consultation follows modifier differences and helpful special cases without manufacturing a loss',()=>{
  const {consultationFocus}=modules['./report-conversation'];
  const group=raw=>({raw,index:3,endIndex:raw.length+2,...classifyNumberGroup(raw,PAIR_LOOKUP)});
  for(const star of Object.keys(TYPE_IDENTITIES)){
    const turns=['plain','hidden','empty'].map(mood=>consultationFocus(star,30,mood).title);
    assert.equal(new Set(turns).size,3,star);
  }
  const get=raw=>{const g=group(raw);return consultationFocus(g.stars[0],30,modules['./report-focus'].modifierMood(g),g)};
  assert.match(get('856').aim,/费时间/);assert.doesNotMatch(get('856').aim,/借|催|拿不回来/);
  assert.match(get('82').title,/愿意帮/);assert.doesNotMatch(get('8002').title,/愿意帮/);
  assert.match(get('145').aim,/机会/);assert.match(get('959').title,/玩笑/);
  assert.notEqual(get('99').title,get('959').title);
  assert.match(get('1053').aim,/哪些符合、哪些不符合/);
  assert.notEqual(block(render('18318002959'),'decision'),block(render('18318002957'),'decision'));
});

test('radar takeaway is one source-specific sentence, not five mid-range templates',()=>{
  const sentence=phone=>render(phone).split('一句话看懂这份画像</span><p>')[1].split('</p>')[0];
  for(const phone of samples){
    const text=sentence(phone);
    assert.ok(text.length>12 && text.length<180, text);
    assert.equal((text.match(/。/g)||[]).length,1);
    assert.doesNotMatch(text,/长期使用|继续用.*号码|换号.*改善|(?<!不)一定|疾病|破财|\d{8}/);
    assert.equal(text,sentence(phone));
  }
  assert.notEqual(sentence('18318002959'),sentence('18318002957'));
  assert.match(sentence('18520283007'),/怕做不好|还没动手|想得多，动手慢/);
  const a=render('18318002959'),b=render('18318002957');
  assert.match(a,/图中更突出：变通、感受/);
  assert.match(b,/图中更突出：变通、行动/);
});

test('chart summary retains specific combinations and does not infer outcomes for mixed effects',()=>{
  const {radarTakeaway}=modules['./report-explanations'];
  const group=raw=>({raw,index:3,endIndex:raw.length+2,...classifyNumberGroup(raw,PAIR_LOOKUP)});
  assert.match(radarTakeaway('tianyi','visible',group('856')),/休息却少了/);
  assert.doesNotMatch(radarTakeaway('tianyi','visible',group('856')),/还款|借钱/);
  assert.match(radarTakeaway('shengqi','growing',group('145')),/互相帮忙/);
  const mixed=radarTakeaway('tianyi','mixed',group('1053'),'有钱被套，也有解套的机会。');
  assert.match(mixed,/有解套的机会/);
  assert.doesNotMatch(mixed,/如果一直这样/);
});

test('the eight shareable roles are distinct editorial identities, not historical matches or psychometric claims',()=>{
  assert.equal(Object.keys(TYPE_IDENTITIES).length,8);
  assert.equal(new Set(Object.values(TYPE_IDENTITIES).map(v=>v.role)).size,8);
  assert.doesNotMatch(JSON.stringify(TYPE_IDENTITIES),/天生|准确率|疾病|保证|历史人物|前世|百分位/);
  assert.equal(TYPE_IDENTITIES.yannian.role,'能干，也爱操心');
});

test('all focus selections are deterministic, traceable and belong to the existing primary type',()=>{
  for(const phone of copyRegressionPhones){
    const a=analysePhone(phone),before=JSON.stringify(a),f=selectReportFocus(a);
    if(!a.matches.length)continue;
    assert.ok(f.anchor,phone);
    assert.ok(a.work.ordered.includes(f.anchor));
    assert.ok(f.anchor.group.stars.includes(a.primary.key));
    assert.equal(f.star,a.primary.key);
    assert.equal(f.domain,consultationDomain(a));
    for(const d of ['work','money','relationship']){
      const r=reportReading(a,d,30);
      assert.ok(a.phone.slice(3).includes(r.pattern),phone+' '+r.pattern);
      assert.ok(r.lead && r.question && r.example);
      assert.ok(r.paragraphs.every(p=>!r.lead.includes(p)));
    }
    assert.equal(JSON.stringify(a),before);
    assert.equal(JSON.stringify(f),JSON.stringify(selectReportFocus(analysePhone(phone))));
  }
});

test('the 6666 regression no longer describes a daring type as delaying every new opportunity',()=>{
  const a=analysePhone('18466196666');
  assert.equal(a.primary.key,'jueming');
  assert.equal(selectReportFocus(a).anchor.group.raw,'96666');
  const work=reportReading(a,'work',30);
  assert.match(work.lead,/行动快|先动手/);
  assert.doesNotMatch(block(render(a.phone),'growth'),/新的机会却总想再等等|想加薪、想换工作，已经想了很久/);
});

test('2959 and 2957 differ in visible character cards, not merely their labels',()=>{
  const a=analysePhone('18318002959'),b=analysePhone('18318002957');
  assert.equal(selectReportFocus(a).anchor.group.raw,'2959');
  assert.equal(selectReportFocus(b).anchor.group.raw,'957');
  assert.notEqual(block(render(a.phone),'character'),block(render(b.phone),'character'));
  assert.notEqual(reportReading(a,'work',30).lead,reportReading(b,'work',30).lead);
  // Shared early groups remain genuinely identical in the source analysis.
  assert.equal(a.work.ordered[0].text,b.work.ordered[0].text);
  assert.equal(a.work.ordered[1].text,b.work.ordered[1].text);
});

test('representative reports remain readable across ages without invented life stages',()=>{
  for(const phone of samples){
    const a=analysePhone(phone);
    for(const d of ['work','money','relationship']){
      const readings=ages.map(age=>reportReading(a,d,age));
      assert.ok(readings.every(r=>r.example.length>=20),phone+' '+d);
      for(const r of readings){
        if(d==='money')assert.ok(!r.example.includes(r.lead),phone+' '+d);
        assert.doesNotMatch(r.example,/你已经退休|你已经结婚|你的孩子|一定会|保证|手术|疾病风险/);
      }
    }
  }
});

test('the visible report does not repeat the former 8336 sentence four times',()=>{
  const html=render('15207558336');
  const repeated='有能力，也肯站出来负责；只是容易把别人的活一起接过来。';
  assert.ok(html.split(repeated).length-1<=1);
  const plain=html.replace(/<dialog\b[^>]*>[\s\S]*?<\/dialog>/g,'').replace(/<details\b[^>]*>[\s\S]*?<\/details>/g,'').replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/g,'').replace(/<[^>]+>/g,'');
  // Added one visible explanation per domain plus a conditional progression;
  // keep that extra substance bounded, rather than hiding everything again.
  assert.ok(plain.length<2200,plain.length);
});

test('cover concern, consultation and share use the same primary focus without personal data',()=>{
  for(const phone of samples){
    const a=analysePhone(phone),f=selectReportFocus(a),r=reportReading(a,f.domain,30);
    const concern=focusHook({...f,mood:r.mood},r.lead),html=render(phone);
    assert.ok(html.includes(concern));
    assert.ok(block(html,'decision').includes(r.lead));
    const data=makeTypeShareData(f.star,a.secondary?.key,buildTypeRadar(a.matches,a.composition.groups),concern,f.role,f.motto);
    assert.equal(data.role,f.role); assert.equal(data.watchout,concern);
    assert.ok(!JSON.stringify(data).includes(phone));
    assert.ok(!('age' in data) && !('gender' in data) && !('contributions' in data));
    assert.equal((html.match(/href="#wechat"/g)??[]).length,1);
  }
});

test('detail deduplication keeps only genuinely additional sentences',()=>{
  assert.deepEqual([...freshDetails('一句重点。另一句解释。一句重点。',['一句重点。'])],['另一句解释。']);
});

test('new everyday names replace card metaphors throughout the rendered report',()=>{
  const types=modules['./eight-types'].EIGHT_TYPES;
  assert.deepEqual(Object.values(types).map(t=>t.name),['热心肠','实在人','主心骨','稳当派','行动派','点子王','细心派','直性子']);
  for(const phone of copyRegressionPhones){
    const html=render(phone);
    assert.doesNotMatch(html,/拿手牌|还有一张牌|心里想了很多，真要开始时却又往后放/);
  }
});

test('expanded explanations remain mode-specific and retain mixed and repeated-zero source details',()=>{
  const {readingExplanation}=modules['./report-explanations'];
  for(const star of Object.keys(TYPE_IDENTITIES))for(const domain of ['work','money','relationship']){
    const variants=['plain','hidden','empty'].map(mood=>readingExplanation(star,mood,domain));
    assert.equal(new Set(variants).size,3);
    assert.ok(variants.every(v=>v.length>30 && v.length<130));
    assert.equal(readingExplanation(star,'mixed',domain),'');
  }
  for(const phone of samples){
    const a=analysePhone(phone);
    for(const domain of ['work','money','relationship']){
      const r=reportReading(a,domain,30);
      const original=freshDetails(r.text,[r.lead,r.example]);
      if(r.mood==='mixed') {
        assert.ok(r.paragraphs.length && r.paragraphs[0].length>40);
        assert.ok(r.example.length>35);
      } else if(r.pattern.includes('00') && r.pattern.includes('82')) {
        if(original.length) assert.deepEqual([...r.paragraphs],[...original]);
      } else assert.ok(r.paragraphs.length,phone+' '+domain);
    }
  }
});

test('fuwei hidden copy says what is being delayed and the age example says why',()=>{
  const raw='202';
  const r=compositionReading({raw,index:3,endIndex:5,...classifyNumberGroup(raw,PAIR_LOOKUP)});
  assert.equal(r.domains.work.lead,'想做，又怕做不好。准备了很久，还是没动手。');
  assert.match(r.domains.work.question,/没开始.*怕哪一步出错/);
  assert.doesNotMatch(r.domains.work.question,/没跟对方说清楚/);
  const example=modules['./report-scenes'].modifierAgeScene('fuwei','hidden','work',30);
  assert.match(example,/视频看了几遍/);
  assert.match(example,/怕火候掌握不好/);
});

test('conditional progression preserves mixed and specific-case boundaries',()=>{
  const {conditionalProgression}=modules['./report-explanations'];
  for(const star of Object.keys(TYPE_IDENTITIES)){
    assert.equal(conditionalProgression(star,'mixed'),undefined);
    const variants=['plain','hidden','empty'].map(mood=>conditionalProgression(star,mood));
    assert.equal(new Set(variants.map(JSON.stringify)).size,3);
    assert.ok(variants.every(v=>v.length===3));
  }
  const group=raw=>({raw,index:3,endIndex:raw.length+2,...classifyNumberGroup(raw,PAIR_LOOKUP)});
  assert.match(conditionalProgression('tianyi','visible',group('856')).join(''),/休息却少了/);
  assert.doesNotMatch(conditionalProgression('tianyi','visible',group('856')).join(''),/借钱|还款/);
  assert.match(conditionalProgression('shengqi','plain',group('82')).join(''),/一起商量/);
  assert.doesNotMatch(conditionalProgression('fuwei','plain',group('99')).join(''),/投简历|工作/);
  assert.doesNotMatch(render('18318002957'),/id="progression-title"/);
  for(const section of ['growth','wealth','relationship']) {
    assert.match(block(render('18318002957'),section),/还有哪些不同的表现/);
    assert.doesNotMatch(block(render('18318002957'),section),/如果一直这样/);
  }
  assert.doesNotMatch(render('18318002957'),/明年财运|一定会破财|保证转运/);
});


test('concrete pair details distinguish decisions and shared expenses without assuming a business',()=>{
  const {pairDetail,expandedReading}=modules['./report-detail'];
  const group=raw=>({raw,index:3,endIndex:raw.length+2,...classifyNumberGroup(raw,PAIR_LOOKUP)});
  const cautious=reportReading(analysePhone('18543434343'),'work',30);
  assert.match(cautious.example,/选择|要求/);
  assert.doesNotMatch(cautious.example,/那份也接过来|加班|替他/);
  const clients=reportReading(analysePhone('18513131313'),'money',30);
  assert.match(clients.example,/各付各的|配送|打包/);
  assert.doesNotMatch(clients.example,/回头客|订单|服务/);
  assert.doesNotMatch(clients.example,/借|催|还款/);
  assert.notEqual(pairDetail(group('13'),'money',30).example,pairDetail(group('31'),'money',30).example);
  assert.equal(pairDetail(group('104'),'work',30),undefined);
  assert.equal(pairDetail(group('154'),'work',30),undefined);
  assert.match(expandedReading('tianyi',group('1053'),'money',30).explanation,/争取该拿的钱.*哪天给.*没有问清/);
  for(const age of ages){
    const repeated=expandedReading('shengqi',group('8002'),'money',age);
    assert.match(repeated.example,/前一笔.*又付了一次/);
    assert.doesNotMatch(repeated.example,/省了不少事/);
  }
});

test('whole reports use clear expressions without acquaintance placeholders across ages',()=>{
  for(const phone of copyRegressionPhones)for(const age of ages){
    const html=render(phone,age);
    assert.doesNotMatch(html,/熟人|会来事|路子广|遇到事知道找谁帮忙|一看这个月的工资|交付/,phone+' '+age);
    for(const section of ['growth','wealth','relationship']){
      const a=analysePhone(phone);if(!a.matches.length)continue;
      const content=block(html,section);
      assert.ok(content.includes('reading-explanation') || modules['./report-focus'].modifierMood(modules['./report-focus'].selectReportFocus(a).anchor?.group)==='mixed',phone+' '+section);
    }
  }
});

test('modified character explains priorities instead of recycling the work and social headline',()=>{
  for(const phone of ['18318002957','18318002959','18520283007','18514014014']){
    const html=render(phone),character=block(html,'character'),a=analysePhone(phone);
    for(const domain of ['work','relationship'])assert.ok(!character.includes(reportReading(a,domain,30).lead));
    const texts=[...character.matchAll(/<p>([^<]+)<\/p>/g)].map(m=>m[1]);
    assert.equal(texts.length,2);assert.notEqual(texts[0],texts[1]);
  }
});


test('shared 13 money copy works across phones and ages without turning every reader into a business owner',()=>{
  const phones=['18527939132','18513131313','18313131313'];
  for(const phone of phones)for(const age of ages){
    const a=analysePhone(phone),r=reportReading(a,'money',age);
    assert.match(r.pattern,/13/);
    assert.match(r.lead,/小额|多付/);
    assert.match(r.example,/付|费用|转|钱/);
    assert.doesNotMatch(r.lead+r.paragraphs.join('')+r.example,/熟客|客户|生意|订单|回头客|工资|房贷/);
    const html=render(phone,age);
    assert.match(block(html,'wealth'),/比如/);
    assert.doesNotMatch(html,/用钱的习惯|比如这样的用钱习惯/);
  }
  const a=analysePhone(phones[0]);
  const extra=reportSupplement(a,'relationship',30);
  assert.equal(extra.pattern,'79');
  assert.match(extra.lead,/直接|提醒/);
  assert.match(extra.example,/批评|语气/);
  assert.doesNotMatch(extra.example,/自己猜|是不是不满意/);
});

test('modifier examples distinguish expectation, instruction, withheld questions and continuing expenses',()=>{
  const {modifierAgeScene}=modules['./report-scenes'];
  const checks=[
    ['tianyi','hidden','relationship',/问起|失落/],
    ['yannian','hidden','relationship',/要求|在意的地方/],
    ['jueming','hidden','relationship',/前面几次|不满/],
    ['wugui','hidden','relationship',/没有问|避开/],
    ['huohai','hidden','work',/早点说|一步还没说清/],
    ['jueming','empty','money',/加钱|补一次/],
    ['yannian','empty','money',/工具|材料/],
    ['huohai','empty','money',/答应|补的钱/],
    ['wugui','empty','money',/旧会员|同时花钱/],
  ];
  for(const [star,mood,domain,topic] of checks)for(const age of ages){
    const text=modifierAgeScene(star,mood,domain,age);
    assert.match(text,topic,`${star} ${mood} ${domain}`);
    assert.ok(text.length>45);
  }
});

test('all rendered cohorts have substantive examples and avoid the discarded business template',()=>{
  for(const phone of [...copyRegressionPhones,'18527939132']){
    const a=analysePhone(phone),before=JSON.stringify(a);
    if(!a.matches.length) continue;
    for(const domain of ['work','money','relationship']){
      const readings=ages.map(age=>reportReading(a,domain,age));
      assert.ok(readings.every(r=>r.example.length>=20),phone+' '+domain);
      for(const r of readings)assert.doesNotMatch(r.lead+r.paragraphs.join('')+r.example,/熟客|希望生意能一直|会事情做完|路子广|会来事/);
    }
    assert.equal(JSON.stringify(a),before);
  }
});

test('same primary type keeps different actual combinations on cover and detailed report',()=>{
  const inputs=['18518999656','18560984506'];
  const analyses=inputs.map(analysePhone);
  assert.deepEqual(analyses.map(a=>a.primary.key),['huohai','huohai']);
  assert.deepEqual(analyses.map(a=>[...a.composition.groups.map(g=>g.raw)]),[['18','8999','9656'],['609','98','84','4506']]);
  for(const age of ages){
    const html=inputs.map(p=>render(p,age));
    const cover=s=>s.split('class="type-cover"')[1].split('class="type-reading-intro"')[0];
    assert.notEqual(cover(html[0]),cover(html[1]));
    assert.match(cover(html[0]),/有自己的判断|不耐烦/);
    assert.match(cover(html[1]),/热心给建议|反悔/);
    for(const d of ['work','money','relationship']) {
      const readings=analyses.map(a=>reportReading(a,d,age));
      assert.notEqual(readings[0].lead,readings[1].lead);
      assert.notEqual(readings[0].example,readings[1].example);
      assert.ok(readings.every(r=>r.paragraphs.length));
    }
  }
  // Carrier changes cannot manufacture report differences.
  assert.deepEqual(reportReading(analysePhone('17760984506'),'work',30),reportReading(analyses[1],'work',30));
});

test('mixed 0 and 5 have concrete dual-effect explanations without losing a trailing zero',()=>{
  const {expandedReading}=modules['./report-detail'];
  const pairByStar={shengqi:'14',tianyi:'13',yannian:'19',fuwei:'11',jueming:'12',wugui:'18',liusha:'16',huohai:'17'};
  for(const [star,pair] of Object.entries(pairByStar))for(const raw of [pair[0]+'50'+pair[1],pair[0]+'05'+pair[1],pair[0]+'5'+pair[1]+'0']){
    const group={raw,index:3,endIndex:raw.length+2,...classifyNumberGroup(raw,PAIR_LOOKUP)};
    assert.equal(modules['./report-focus'].modifierMood(group),'mixed');
    for(const d of ['work','money','relationship']){
      const detail=expandedReading(star,group,d,30);
      assert.ok(detail.explanation.length>25 && detail.example.length>=20);
      assert.doesNotMatch(detail.example,/同事|客户|公司|老板|开会|工资|副业|简历|约好约|钱的钱/);
      if(raw.endsWith('0')) {
        const tailored=d==='money'?modules['./pair-money-modifiers'].pairMoneyModifier(group,30):undefined;
        if(tailored)assert.equal(detail.example,tailored.example);
        else if(d==='relationship') {
          const end={raw:pair+'0',index:3,endIndex:5,...classifyNumberGroup(pair+'0',PAIR_LOOKUP)};
          assert.ok(detail.explanation.includes(expandedReading(star,end,d,30).explanation));
        }
        else {
          const plainEnding={raw:pair+'0',index:3,endIndex:5,...classifyNumberGroup(pair+'0',PAIR_LOOKUP)};
          assert.ok(detail.explanation.includes(modules['./report-personal'].personalReading(star,plainEnding,d,30).explanation));
          assert.notEqual(detail.example,expandedReading(star,{raw:pair[0]+'05'+pair[1],index:3,endIndex:6,...classifyNumberGroup(pair[0]+'05'+pair[1],PAIR_LOOKUP)},d,30).example);
        }
      }
    }
  }
});

test('remaining distinct groups are accessible instead of being dropped after one supplement',()=>{
  const a=analysePhone('18560984506');
  for(const d of ['work','money','relationship']){
    const items=reportSupplements(a,d,30),html=render(a.phone);
    assert.ok(items.length>=(d==='money'?1:2));
    assert.equal(new Set(items.map(x=>x.pattern)).size,items.length);
    for(const item of items){
      assert.ok(a[d].ordered.some(x=>x.group.raw===item.pattern && x.group.index===item.index));
      assert.ok(html.includes(item.lead));
      assert.doesNotMatch(block(html,d==='work'?'growth':d==='money'?'wealth':'relationship'),/有没有这样的时候/);
    }
    assert.match(html,/还有哪些不同的表现/);
  }
});

test('all report cohorts use ordinary daily scenes without assigning a job or school status',()=>{
  for(const p of [...copyRegressionPhones,'18518999656','18560984506'])for(const age of ages){
    const html=render(p,age);
    assert.doesNotMatch(html,/同事|客户|老板|公司资源|开会时|下班时间|工作汇报|工资|做副业|接点私活|投简历|你的孩子|约好约|钱的钱/);
    for(const d of ['work','money','relationship']){
      const a=analysePhone(p),main=reportReading(a,d,age);
      const examples=[main.example,...reportSupplements(a,d,age).map(x=>x.example)];
      assert.equal(new Set(examples).size,examples.length,p.slice(-4)+' '+age+' '+d);
      assert.doesNotMatch(examples.join(''),/同学|作业|实习|已经退休|已经结婚/);
    }
  }
});


test('all 64 pair personalities and 77 documented domain distinctions are covered',()=>{
  const characters=modules['./character-readings'].PAIR_CHARACTERS;
  const {pairDetail,expandedReading}=modules['./report-detail'];
  assert.equal(Object.keys(characters).length,64);
  let count=0;
  for(const domain of ['work','money','relationship']){
    const seen=new Map();
    for(const [pair,voice] of Object.entries(PAIR_VOICES)){
      assert.ok(characters[pair].outside.scene.length>25&&characters[pair].inside.scene.length>25,pair);
      if(!voice[domain])continue;
      count++;
      const group={raw:pair,index:3,endIndex:4,...classifyNumberGroup(pair,PAIR_LOOKUP)};
      const detail=pairDetail(group,domain,30)??expandedReading(group.stars[0],group,domain,30);
      assert.ok(detail?.explanation&&detail.example,pair+' '+domain);
      if(seen.has(detail.explanation))assert.equal(voice[domain],seen.get(detail.explanation),pair+' lost a distinct source meaning');
      seen.set(detail.explanation,voice[domain]);
    }
  }
  assert.equal(count,77);
});

test('all 235 documented triple-domain readings reach the report at their actual positions',()=>{
  const {TRANSITION_COVERAGE,transitionDetail}=modules['./report-transition-detail'];
  let count=0;
  for(const row of TRANSITION_COVERAGE)for(const pattern of row.patterns){
    const a=analysePhone('185'+pattern.padEnd(8,pattern.at(-1)));
    assert.ok(a[row.domain].ordered.some(e=>e.group.raw===pattern||e.supplements?.some(s=>s.pattern===pattern)));
    const expected=transitionDetail(pattern,row.domain,30);
    const visible=[reportReading(a,row.domain,30),...reportSupplements(a,row.domain,30)];
    assert.ok(visible.some(r=>r.example===expected.example),pattern+' '+row.domain);
    assert.equal(transitionDetail(pattern[0]+'0'+pattern.slice(1),row.domain,30),undefined);
    assert.equal(transitionDetail(pattern[0]+'5'+pattern.slice(1),row.domain,30),undefined);
    count++;
  }
  assert.equal(count,235);
  assert.equal(transitionDetail('27939132','money',30),undefined);
});

test('merged forward and reverse pairs retain both meanings, including under modifiers',()=>{
  const {expandedReading,pairDetail}=modules['./report-detail'];
  const group=raw=>({raw,index:3,endIndex:raw.length+2,...classifyNumberGroup(raw,PAIR_LOOKUP)});
  const a=analysePhone('18514141414');
  const main=reportReading(a,'money',30),extra=reportSupplements(a,'money',30);
  assert.equal(main.example,pairDetail(group('14'),'money',30).example);
  assert.ok(extra.some(r=>r.facetPattern==='41'&&r.example===pairDetail(group('41'),'money',30).example));
  const modified=expandedReading('shengqi',group('10414'),'money',30);
  assert.ok(modified.context.includes(pairDetail(group('14'),'money',30).explanation));
  assert.ok(modified.context.includes(pairDetail(group('41'),'money',30).explanation));
});

test('the four money subjects remain different with hidden, visible, trailing and mixed modifiers',()=>{
  const {expandedReading}=modules['./report-detail'];
  const forms=(a,b)=>[a+'0'+b,a+'5'+b,a+b+'0',a+b+'5',a+'05'+b,a+'5'+b+'0'];
  const pairs=['16','18','37','63'];
  for(let form=0;form<6;form++)for(const age of ages){
    const details=pairs.map(p=>{const raw=forms(...p)[form];const g={raw,index:3,endIndex:raw.length+2,...classifyNumberGroup(raw,PAIR_LOOKUP)};return expandedReading(g.stars[0],g,'money',age)});
    assert.equal(new Set(details.map(d=>d.lead)).size,4);
    assert.equal(new Set(details.map(d=>d.example)).size,4);
    assert.match(details[0].explanation,/钱|到账|收入/);
    assert.match(details[1].explanation,/生活费|吃饭/);
    assert.match(details[2].explanation,/什么时候还|还钱|还款|哪天|日期/);
    assert.match(details[3].explanation,/问|开口|联系|哪天|日期/);
  }
});

test('mixed character retains an ending zero instead of always becoming hidden',()=>{
  const {characterDetail}=modules['./report-conversation'];
  const group=raw=>({raw,index:3,endIndex:raw.length+2,...classifyNumberGroup(raw,PAIR_LOOKUP)});
  for(const pair of ['14','13','19','11','12','18','16','17']){
    const a=group(pair[0]+'5'+pair[1]+'0'),b=group(pair[0]+'05'+pair[1]),c=group(pair+'0');
    const ending=characterDetail(a.stars[0],a),hidden=characterDetail(b.stars[0],b),empty=characterDetail(c.stars[0],c);
    assert.equal(ending.inside.title,empty.inside.title);
    assert.notEqual(ending.inside.title,hidden.inside.title);
  }
});

test('all 64 pairs across 12 modifier shapes and five ages remain readable and traceable',()=>{
  const shapes=(a,b)=>[a+b,a+'0'+b,a+'5'+b,a+b+'0',a+b+'5','0'+a+b,'5'+a+b,a+'05'+b,a+'50'+b,a+'5'+b+'0',a+'0'+b+'5',a+'00'+b];
  let cases=0;
  for(const pair of Object.keys(PAIR_VOICES))for(const raw of shapes(...pair)){
    const a=analysePhone('185'+raw.padEnd(8,pair[1])),before=JSON.stringify(a);
    for(const age of ages)for(const domain of ['work','money','relationship']){
      const main=reportReading(a,domain,age),extras=reportSupplements(a,domain,age);
      assert.ok(main.lead&&main.paragraphs.length&&main.example.length>25,raw+' '+domain);
      assert.doesNotMatch([main.lead,...main.paragraphs,main.example,...extras.flatMap(e=>[e.lead,e.context,e.explanation,e.example])].join(''),/undefined|\[object Object\]|熟人|同事|客户|老板|工资|交付|尚未结清|占住开销/);
      for(const extra of extras)assert.equal(a.phone.slice(extra.index,extra.endIndex+1),extra.pattern);
      assert.equal(new Set([main.example,...extras.map(e=>e.example)]).size,extras.length+1);
      cases++;
    }
    assert.equal(JSON.stringify(a),before);
  }
  assert.equal(cases,64*12*5*3);
});


test('advantages describe personal strengths and useful work types, while money names decisions',()=>{
  const stars=new Set();
  for(const phone of copyRegressionPhones){
    const a=analysePhone(phone);if(!a.matches.length)continue;
    stars.add(a.primary.key);
    const work=reportReading(a,'work',30),money=reportReading(a,'money',30);
    assert.ok(work.strength?.length>10 && work.application?.length>10,phone);
    assert.ok(work.watchout && work.watchout!==work.lead,phone+' advantage must not become the loss label');
    assert.ok(money.style?.length>3,phone);
    const html=render(phone),growth=block(html,'growth'),wealth=block(html,'wealth');
    assert.match(growth,/<h3>你的优势<\/h3>/);
    assert.match(growth,/适合什么类型的工作/);
    assert.match(wealth,/<h3>你的用钱习惯<\/h3>/);
    assert.match(block(html,'relationship'),/<h3>人际关系<\/h3>/);
    assert.doesNotMatch(html,/你的做事长处|做事有什么长处|面对钱，你在意什么/);
    for(const domain of ['work','money','relationship']){
      const main=reportReading(a,domain,30);
      if(domain==='money')assert.equal(block(html,'wealth').split(main.example).length-1,1);
      else assert.doesNotMatch(block(html,domain==='work'?'growth':'relationship'),/有没有这样的时候/);
      if(domain==='money')for(const extra of reportSupplements(a,domain,30))assert.ok(!block(html,'wealth').includes(extra.example));
    }
  }
  assert.equal(stars.size,8);
});

test('personal examples distinguish spending choices and work habits without a social story',()=>{
  const read=(pair,domain)=>reportReading(analysePhone('185'+pair.repeat(4)),domain,30);
  const money=[['16',/超前/],['21',/冲动/],['83',/超前/],['86',/谨慎/],['61',/情绪|体验/],['48',/实用|使用价值/]];
  for(const [pair,style] of money){
    const x=read(pair,'money');assert.match(x.style,style);
    assert.doesNotMatch(x.example,/朋友|别人|对方|大家|同事/);
  }
  const examples=['19','21','24','34','47','64','81','84'].map(p=>read(p,'work').example);
  assert.equal(new Set(examples).size,examples.length);
  assert.doesNotMatch(examples.join(''),/朋友|别人|对方|大家|同事/);
  assert.match(read('24','work').paragraphs.join(''),/准备不完|没开始/);
  assert.match(read('19','work').application,/排查|实际任务/);
});


test('money labels summarize the documented habit before one short illustrative example',()=>{
  const read=pair=>reportReading(analysePhone('185'+pair.repeat(4)),'money',30);
  const cases=[['21','冲动消费',/限时|优惠/],['16','超前消费',/到账|收到/],['61','情绪消费',/心情|开心/],['68','谨慎省钱',/耗材|配件/],['83','超前消费，有月光倾向',/分期/]];
  for(const [pair,style,reason] of cases){
    const x=read(pair);assert.equal(x.style,style);assert.match(x.lead+x.paragraphs.join(''),reason);
    assert.ok(x.example.length>=20&&x.example.length<95);
    const html=block(render('185'+pair.repeat(4)),'wealth');
    assert.ok(html.indexOf(style)<html.indexOf(x.example));
  }
  assert.doesNotMatch(read('86').style,/月光|冲动/);
  for(const phone of copyRegressionPhones){
    if(!analysePhone(phone).matches.length)continue;
    const html=render(phone);
    assert.doesNotMatch(html,/下单快，算账慢|看不懂的费用没问|公园野餐|你就觉得他没听明白/);
    assert.doesNotMatch(block(html,'wealth'),/你有[一二三四五六七八九十0-9]+张信用卡/);
  }
});

test('relationship summaries state the interaction and possible misunderstanding directly',()=>{
 const {directRelationship}=modules['./report-relationship'];
 const group=raw=>({raw,index:3,endIndex:raw.length+2,...classifyNumberGroup(raw,PAIR_LOOKUP)});
 const plain=directRelationship('huohai',group('46'));
 assert.match(plain.lead,/热心给建议/);assert.match(plain.explanation,/还没把情况说完|急着纠正/);
 const mixed=directRelationship('huohai',group('4506'));
 assert.equal(mixed.context,plain.explanation);
 assert.match(mixed.explanation,/主动提建议/);assert.match(mixed.explanation,/怕争执/);
 assert.notEqual(mixed.explanation,directRelationship('huohai',group('4560')).explanation);
 const bodies=Object.keys(PAIR_VOICES).map(p=>directRelationship(group(p).stars[0],group(p)).explanation);
 assert.equal(new Set(bodies).size,64);
 for(const phone of copyRegressionPhones)if(analysePhone(phone).matches.length)assert.doesNotMatch(block(render(phone),'relationship'),/<aside>|有没有这样的时候|真正的不满却常没说透/);
});


test('zero-mode spending subjects preserve the rule instead of all becoming impulse buying',()=>{
 const read=raw=>{const g={raw,index:3,endIndex:raw.length+2,...classifyNumberGroup(raw,PAIR_LOOKUP)};return modules['./report-detail'].expandedReading(g.stars[0],g,'money',30);};
 assert.match(read('140').explanation,/返现|赠送/);
 assert.match(read('130').explanation,/储蓄|手头/);assert.match(read('130').style,/月光/);
 assert.match(read('109').explanation,/小配件|材料|总开销/);
 assert.match(read('101').explanation,/比较|质量/);
 assert.match(read('110').explanation,/旧会员|租用|临时替代/);
 assert.match(read('102').explanation,/退款|多久能退/);
 assert.match(read('120').explanation,/追加|补/);
 assert.match(read('803').explanation,/开心|实用/);
 assert.match(read('8002').example,/前一笔.*又付了一次/);
 const a=analysePhone('18560984506'),extras=reportSupplements(a,'money',30);
 assert.ok(extras.some(x=>x.pattern==='609'));
 assert.ok(!extras.some(x=>x.pattern==='98'||x.pattern==='84'));
});

test('modified personalities retain the actual pair motivation and distinguish a continuing five',()=>{
 const {characterDetail}=modules['./report-conversation'];
 const {PAIR_CHARACTERS}=modules['./character-readings'];
 const group=raw=>({raw,index:3,endIndex:raw.length+2,...classifyNumberGroup(raw,PAIR_LOOKUP)});
 for(const pair of Object.keys(PAIR_CHARACTERS).filter(p=>p!=='99')){
  for(const raw of [pair[0]+'0'+pair[1],pair[0]+'5'+pair[1],pair+'0',pair+'5',pair[0]+'05'+pair[1]]){
   const g=group(raw),d=characterDetail(g.stars[0],g);
   assert.equal(d.outside.scene,PAIR_CHARACTERS[pair].outside.scene,pair+' outside');
   assert.ok(d.inside.scene.includes(PAIR_CHARACTERS[pair].inside.scene.split('。')[0]+'。'),pair+' motivation');
  }
  const middle=group(pair[0]+'5'+pair[1]),end=group(pair+'5');
  assert.notEqual(characterDetail(middle.stars[0],middle).inside.scene,characterDetail(end.stars[0],end).inside.scene,pair+' five position');
 }
 const a=modules['./report-detail'].expandedReading('liusha',group('165'),'money',30);
 const b=modules['./report-detail'].expandedReading('liusha',group('156'),'money',30);
 assert.notEqual(a.explanation,b.explanation);
 assert.match(a.explanation,/习惯|下一笔/);
});

test('personality copy describes the person and work exceptions keep direct strengths',()=>{
 const {PAIR_CHARACTERS}=modules['./character-readings'];
 assert.match(PAIR_CHARACTERS['83'].outside.title,/细腻|敏感/);
 assert.match(PAIR_CHARACTERS['89'].outside.title,/独立|好强/);
 assert.match(PAIR_CHARACTERS['46'].outside.title,/主见|道理/);
 assert.notEqual(PAIR_CHARACTERS['89'].inside.scene,PAIR_CHARACTERS['46'].inside.scene);
 const titles=Object.values(PAIR_CHARACTERS).map(c=>c.outside.title);
 assert.equal(new Set(titles).size,64);
 for(const card of Object.values(PAIR_CHARACTERS))for(const side of ['outside','inside']){
  assert.doesNotMatch(card[side].scene,/公园|野餐|教程|买了|付款|先做什么|再找谁/);
 }
 for(const raw of ['154','145','82','99']){
  const g={raw,index:3,endIndex:raw.length+2,...classifyNumberGroup(raw,PAIR_LOOKUP)};
  const d=modules['./report-detail'].expandedReading(g.stars[0],g,'work',30);
  assert.match(d.application,/可考虑/);
  assert.ok(d.strength.length>15);
  assert.doesNotMatch(d.explanation,/朋友请你|准备.*出游|常联系的朋友/);
 }
});

test('tailored spending modifiers omit their repeated base explanation but keep other merged pairs',()=>{
 const {expandedReading}=modules['./report-detail'];
 const {personalBase}=modules['./report-personal'];
 const group=raw=>({raw,index:3,endIndex:raw.length+2,...classifyNumberGroup(raw,PAIR_LOOKUP)});
 const subjects={'16':/到账|收到/,'18':/几笔|生活费/,'37':/还款|垫/,'63':/催|还/};
 for(const [pair,subject] of Object.entries(subjects)){
  for(const raw of [pair[0]+'0'+pair[1],pair+'0',pair[0]+'05'+pair[1],pair[0]+'0'+pair[1]+'5',pair[0]+'5'+pair[1],pair+'5']){
   const g=group(raw),d=expandedReading(g.stars[0],g,'money',30);
   assert.equal(d.context,undefined,raw+' has no second pair to explain');
   assert.match(d.explanation,subject,raw+' keeps its own financial subject');
  }
 }
 const merged=group('16061'),d=expandedReading(merged.stars[0],merged,'money',30);
 assert.equal(merged.base,'161');
 assert.equal(d.context,personalBase(merged.stars[0],'61','money',30,true).explanation);
 assert.ok(!d.context.includes(personalBase(merged.stars[0],'16','money',30,true).explanation));
});

test('spending summary explains its main habit before additional pair meanings',()=>{
 const phone='18516061616',a=analysePhone(phone),d=reportReading(a,'money',30);
 assert.equal(d.style,'超前消费');
 assert.match(d.paragraphs[0],/到账|收到/);
 assert.match(d.paragraphs.slice(1).join(''),/情绪|奖励自己/);
 const main=block(render(phone),'wealth').split('<details')[0];
 assert.match(main,/到账/);
 assert.doesNotMatch(main,/情绪低落|奖励自己/);
 for(const phone of copyRegressionPhones){
  const analysis=analysePhone(phone);if(!analysis.matches.length)continue;
  for(const extra of reportSupplements(analysis,'money',30)){
   if(!extra.context||!extra.explanation||!extra.style)continue;
   const section=block(render(phone),'wealth');
   const item=section.slice(section.indexOf('<h4>'+extra.lead+'</h4>')).split('</div>')[0];
   assert.ok(item.indexOf(extra.explanation)<item.indexOf(extra.context),extra.pattern+' supplement order');
  }
 }
});
