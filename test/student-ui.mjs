// jalankan kompilasi terlebih dahulu dan sediakan playwright serta chromium melalui lingkungan atau pemasangan lokal
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { once } from "node:events";
import { buatSoal } from "../server/soal.js";
import { startServer } from "../server/startup.js";
// memuat playwright dan membuka server dengan berkas data yang terisolasi
const {chromium} = await import(process.env.PLAYWRIGHT_PATH || "playwright");
const dir = await mkdtemp(join(tmpdir(),"student-browser-"));
const server = await startServer({DATA_FILE:join(dir,"db.json"), NODE_ENV:"test", PORT:"0",LOCAL_DEMO:"1",
  SESSION_SECRET:"student-browser-test-session-secret",ADMIN_CLASS:"4A"});
if (!server.listening) await once(server,"listening");
const url = "http://127.0.0.1:"+server.address().port;
let browser;
try {
  browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  for (const width of [390,1280,320,768,1440]) {
    const touch = width<600;
    const page = await browser.newPage({viewport:{width,height:844},hasTouch:touch,reducedMotion:touch?"reduce":"no-preference"});
    page.setDefaultTimeout(10000);
    const errors=[];
    page.on("pageerror",err=>errors.push(err.message));
    const post = async (path,data={})=>{
      const res = await page.request.post(url+"/api/"+path,{headers:{Origin:url},data});
      assert.ok(res.ok(),path+" "+res.status());
      return res.json();
    };
    const studentName = ({320:"Ana",390:"Dina",768:"Budi",1280:"Sari",1440:"Dani"})[width];
    const password = "rahasia1";
    const bank = buatSoal().slice(0,10);
    const el = selector=>page.locator(selector);
    const click = name=>page.getByRole("button",{name,exact:true}).click();
    async function check(screen) {
      await page.evaluate(() => document.fonts.ready);
      assert.deepEqual(errors,[]);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),screen);
      if(process.env.SHOTS && [390,1280].includes(width)) await page.screenshot({path:join(process.env.SHOTS,width+screen+".png"),fullPage:!screen.startsWith("tour") && screen !== "success"});
    }
    let starts = 0;
    page.on("request", req => { if (req.url().endsWith("/start")) starts++; });
    // membuka aplikasi pada peramban untuk menguji alur siswa
    await page.goto(url);
    const registrationTab = page.getByRole("button", { name: "Registrasi", exact: true });
    const registrationToggle = page.getByRole("button", { name: "Buat akun baru", exact: true });
    await registrationTab.or(registrationToggle).filter({ visible: true }).click();
    const registration = page.getByRole("form", { name: "Registrasi" });
    await registration.getByLabel("Nama (dipakai untuk login)").fill(studentName);
    await registration.getByLabel("Kata sandi baru (min. 6)").fill(password);
    await registration.getByLabel("Ulangi kata sandi").fill(password);
    await registration.getByRole("button", { name: "Daftar", exact: true }).click();
    async function checkSpotlight(selector) {
      await page.waitForFunction(selector => {
        const target = document.querySelector(selector)?.getBoundingClientRect();
        const spot = document.querySelector(".tour-shade[data-spotlight]")?.getBoundingClientRect();
        const dialog = document.querySelector(".student-tour")?.getBoundingClientRect();
        return target && spot && dialog && Math.abs(target.top - spot.top - 4) < 1 &&
          target.top >= 0 && target.bottom <= dialog.top;
      }, selector);
    }
    await el(".student-tour").waitFor();
    await checkSpotlight(".pet-choices");
    await check("tour");
    if (width === 320) await page.keyboard.press("Escape");
    else {
      await page.getByRole("button", {name:"Lanjut", exact:true}).focus();
      await page.keyboard.press("Enter");
      await el('.castle').waitFor();
      await checkSpotlight(".castle .floor[aria-current=step]");
      await check("tour-map");
      await click("Lanjut");
      const practice = el(".student-tour .latihan-kelompok");
      await practice.getByRole("heading", { name: "Latihan kotak pensil" }).waitFor();
      await check("tour-practice");
      if ([390, 1280].includes(width)) {
        const firstCard = practice.getByRole("button", { name: "Ada 3 kotak. Tiap kotak berisi 4 pensil.", exact: true });
        if (touch) await firstCard.tap();
        else {
          const source = await firstCard.boundingBox();
          const target = await practice.locator("[data-slot='0']").boundingBox();
          await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
          await page.mouse.down();
          await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 12 });
          await page.mouse.up();
        }
        await practice.locator("[data-slot='0']").getByText("Ada 3 kotak. Tiap kotak berisi 4 pensil.").waitFor();
        await click("Hitung 3 × 4.");
        await click("Jumlah semua pensil adalah __.");
        await click("Periksa susunan");
        const options = practice.getByRole("radio");
        assert.equal(await options.count(), 3);
        await practice.getByRole("radio", { name: "7", exact: true }).check();
        await click("Periksa jawaban");
        await practice.getByRole("status").getByText("Coba lagi. Hitung empat pensil untuk setiap kotak.").waitFor();
        await practice.getByRole("radio", { name: "12", exact: true }).check();
        await click("Periksa jawaban");
        await practice.getByRole("status").getByText("Benar! Jumlahnya 12 pensil.").waitFor();
        await click("Siap!");
      } else {
        await click("Lewati");
      }
      assert.equal(starts, 0);
      assert.equal(await el(".home-quest .pixel-button").evaluate(btn => btn === document.activeElement),true);
    }
    await el(".student-tour").waitFor({state:"hidden"});
    await click(touch ? "Ayam" : width===768 ? "Hamster" : "Kucing");
    await el('.pet-choices [aria-pressed=true]').waitFor();
    await check("home");
    await click("Lainnya");
    await check("menu");
    await click("Survei");
    const earlySurvey = el(".survey-form");
    await earlySurvey.getByText("Apa yang paling bikin kamu sulit lanjut?").waitFor();
    assert.equal(await earlySurvey.locator("legend").count(),1);
    await earlySurvey.locator("label").first().click();
    if (process.env.SHOTS && width === 390) {
      await earlySurvey.screenshot({path:join(process.env.SHOTS,"390-survei-opsional.png")});
    }
    await click("Kirim jawaban");
    await earlySurvey.waitFor({state:"hidden"});
    await click("5 soal selesai");
    await earlySurvey.getByText("Seberapa seru bermain MonHeroes sejauh ini?").waitFor();
    await earlySurvey.locator("label").last().click();
    if (process.env.SHOTS && width === 390) {
      await el(".survey-list").screenshot({path:join(process.env.SHOTS,"390-survei-jawab-lebih-awal.png")});
    }
    await click("Kirim jawaban");
    await el(".survey-list").getByText("5 soal selesai",{exact:true}).waitFor({state:"hidden"});
    if (process.env.SHOTS && width === 390) {
      await el(".survey-list").screenshot({path:join(process.env.SHOTS,"390-survei-tersisa.png")});
    }
    for (const q of bank.slice(0,9)) {
      const path = "questions/"+q.id;
      await post(path+"/start");
      await post(path+"/answer",{susunan:q.solutions[0]});
      const result = await post(path+"/answer",{isian:q.terima[0]});
      assert.ok(result.selesai);
      assert.equal(result.survey,null);
    }
    await click("Peta");
    await el(".castle > img").evaluate(img => img.decode());
    assert.equal(await el(".floor").count(),5);
    await check("castle");
    await el(".floor").nth(1).click();
    await el(".floor [role=status]").waitFor();
    await el(".floor").first().click();
    await el(".welcome").waitFor();
    assert.equal(await el(".castle-room").getAttribute("src"),"/img/castle.png");
    await el(".castle-room").evaluate(img => img.decode());
    await check("intro");
    assert.equal(starts,0);
    await click("Mulai soal");
    const q = bank[9];
    const card = page.getByRole("button",{name:q.cards[q.solutions[0][0]],exact:true});
    const slot = el(".slot").first();
    await card.waitFor();
    assert.equal(starts,1);
    await check("game");
    await el(".mission .guide").click();
    await check("hint");
    await el(".mission .guide").click();
    await slot.evaluate(e=>window.scrollBy(0,e.getBoundingClientRect().top-200));
    if (touch) {
      const session = await page.context().newCDPSession(page);
      const a=await card.boundingBox(), b=await slot.boundingBox();
      const y=await page.evaluate(()=>scrollY);
      const send=(type,touchPoints)=>session.send("Input.dispatchTouchEvent",{type,touchPoints});
      await send("touchStart",[{x:a.x+30,y:a.y+20}]);
      await send("touchMove",[{x:b.x+30,y:b.y+20}]);
      await send("touchEnd",[]);
      assert.equal(await page.evaluate(()=>scrollY),y);
      assert.equal(await page.evaluate(()=>document.getAnimations().length),0);
    } else await card.dragTo(slot);
    await el('.slot[data-isi=true]').waitFor();
    for (const i of q.solutions[0].slice(1)) {
      const option = page.getByRole("button", { name:q.cards[i], exact:true });
      if (width === 1280) await option.press("Enter");
      else await option.click();
    }
    await click("Periksa susunan");
    await el(".success-pop").waitFor({state:"attached"});
    assert.equal(await el(".success-pop").isVisible(),!touch);
    await page.getByRole("radio", { name: q.pilihan.find((choice) => choice !== q.jawaban), exact: true }).check();
    await check("choices");
    await click("Periksa jawaban");
    await el(".retry").waitFor();
    assert.equal(await el(".success-pop").count(),0);
    await click("Coba lagi");
    await page.getByRole("radio", { name: q.jawaban, exact: true }).check();
    await click("Periksa jawaban");
    await page.getByText(q.umpan_balik, { exact: true }).waitFor();
    await el(".celebration strong").waitFor();
    await el(".success-pop.solved").waitFor({state:"attached"});
    if (!touch) {
      await page.waitForFunction(() => Number(getComputedStyle(document.querySelector(".success-pop.solved")).opacity) > .9);
      await check("success");
    }
    await check("result");
    const survey = el(".survey-form");
    await survey.waitFor();
    assert.equal(await survey.locator("legend").count(), 1);
    assert.equal(await page.getByRole("button",{name:"Lanjut ke Level 2"}).count(),0);
    assert.equal(await survey.getByRole("button",{name:"Kirim jawaban"}).isDisabled(),true);
    await survey.locator("label").nth(3).click();
    if (process.env.SHOTS && [390,1280].includes(width)) {
      await survey.screenshot({path:join(process.env.SHOTS,width+"-survei-wajib.png")});
    }
    if (width !== 768) {
      await click("Kirim jawaban");
      await page.getByRole("button",{name:"Lanjut ke Level 2"}).waitFor();
    }
    if (touch) {
      assert.equal(await el(".reward-confetti").isVisible(),false);
    } else {
      await click("Buka peti Level 1");
      await page.getByText("Pita Merah tersimpan di Koleksi.").waitFor();
    }
    if (width === 768) {
      // memastikan perubahan yang tersimpan tetap tampil setelah halaman dimuat ulang
      await page.reload();
      await click("Lainnya");
      await click("Survei");
      await survey.getByText("Survei untuk 10 soal").waitFor();
      await survey.locator("label").nth(3).click();
      await click("Kirim jawaban");
      await survey.waitFor({state:"hidden"});
      assert.equal(await el(".survey-list").getByText("10 soal selesai",{exact:true}).count(),0);
      await el(".survey-list").getByText("15 soal selesai",{exact:true}).waitFor();
      await click("Peta");
    } else {
      await click("Kembali ke peta");
    }
    await el('.floor[data-locked=false]').nth(1).waitFor();
    await el(".floor").first().click();
    await el(".welcome").waitFor();
    await click("Kembali ke peta");
    for (const label of ["Koleksi","Catatan","Ringkasan","Misi","Papan Skor","Profil","Beranda"]) {
      if (!await page.getByRole("button",{name:label,exact:true}).isVisible()) await click("Lainnya");
      await click(label);
      await check(label);
      if (label === "Koleksi") {
        assert.equal(await el(".accessory-slots button").count(),5);
        if (touch) await click("Buka peti Level 1");
        assert.equal(await el(".pending-chests").count(),0);
        await click("Pita Merah");
        await el('.wardrobe .worn-accessory').evaluate(img => img.decode());
        await check("wardrobe-equipped");
      }
      if (label === "Catatan" && width === 390) {
        assert.equal(await page.getByRole("button", {name:"Ulangi tur"}).count(),0);
        await click("Coba latihan");
        await check("tutorial");
        for (const calculation of ["Hitung 4 + 4 + 4.", "Hitung 3 × 4."]) {
          await click("Ada 3 kotak. Tiap kotak berisi 4 pensil.");
          await click(calculation);
          await click("Jumlah semua pensil adalah __.");
          await click("Periksa susunan");
          const practice = el(".latihan-kelompok");
          const choices = practice.getByRole("radio");
          assert.equal(await choices.count(), 3);
          assert.ok(await choices.evaluateAll((options) => options.every((option) => !option.checked)));
          if (calculation === "Hitung 4 + 4 + 4.") {
            await click("Periksa jawaban");
            await practice.getByRole("status").getByText("Pilih jawabanmu dulu.").waitFor();
            await practice.getByRole("radio", { name: "7", exact: true }).check();
            await click("Periksa jawaban");
            await practice.getByRole("status").getByText("Coba lagi. Hitung empat pensil untuk setiap kotak.").waitFor();
          }
          await practice.getByRole("radio", { name: "12", exact: true }).check();
          if (process.env.SHOTS && calculation === "Hitung 3 × 4.") {
            await practice.screenshot({ path: join(process.env.SHOTS, "tutorial-answer-choices.png") });
          }
          await click("Periksa jawaban");
          await el(".latihan-kelompok [role=status]").getByText("Benar! Jumlahnya 12 pensil.").waitFor();
          await click("Ulangi latihan");
        }
      }
    }
    // memastikan perubahan yang tersimpan tetap tampil setelah halaman dimuat ulang
    await page.reload();
    await el(".home-quest .worn-accessory").waitFor();
    assert.equal(await el(".student-tour").count(),0);
    if (width === 1280) {
      const returning = await browser.newPage({ viewport: { width, height: 844 } });
      try {
        await returning.goto(url);
        const login = returning.getByRole("form", { name: "Login", exact: true });
        await login.getByLabel("Nama").fill(studentName);
        await login.getByLabel("Kata sandi", { exact: true }).fill(password);
        await login.getByRole("button", { name: "Masuk", exact: true }).click();
        await returning.locator(".home-quest").waitFor();
        assert.equal(await returning.locator(".student-tour").count(),0);
        if (process.env.SHOTS) await returning.screenshot({path:join(process.env.SHOTS,"returning-student.png")});
      } finally {
        await returning.close();
      }
    }
    if (width === 390) {
      const allQuestions = buatSoal();
      for (const q of allQuestions.slice(10, 40)) {
        const path = "questions/" + q.id;
        await post(path + "/start");
        await post(path + "/answer", { susunan: q.solutions[1] });
        const result = await post(path + "/answer", { isian: q.terima[0] });
        if (result.survey) await post("surveys/" + result.survey.id, { answer: 0 });
      }
      await click("Peta");
      await el(".floor").nth(4).click();
      await click("Mulai soal");
      const q = allQuestions[40];
      await page.getByRole("button", { name: q.cards[0], exact: true }).waitFor();
      assert.equal(await el(".game button.soal").count(), 5);
      assert.equal(await el(".game .slot").count(), 3);
      await check("level5");
    }
    console.log(width,"passed");
    await page.close();
  }
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
  await rm(dir,{recursive:true,force:true});
}
