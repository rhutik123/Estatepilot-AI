import {test,expect} from "@playwright/test"
for (const role of ["admin","sales"]){
 test(role+" demo workflow",async({page})=>{
 if(role==="sales")await page.setViewportSize({width:390,height:844})
 await page.goto("/")
 await page.getByLabel("Username").fill(role)
 await page.getByLabel("Password").fill(process.env["DEMO_"+role.toUpperCase()+"_PASSWORD"]!)
 await page.getByRole("button",{name:"Sign in"}).click()
 await expect(page.getByText("Demo data")).toBeVisible()
 await page.getByLabel("Search").fill("Demo buyer 02")
 await expect(page.locator("tbody tr")).toHaveCount(1)
 await page.getByLabel("Call history Demo buyer 02").click()
 await expect(page.getByText("Call history",{exact:true})).toBeVisible()
 await page.keyboard.press("Escape")
 await page.getByRole("button",{name:"Units",exact:true}).click()
 await page.getByLabel("Filter").selectOption("available")
 await expect(page.locator("tbody tr").first()).toBeVisible()
 await expect(page.getByRole("button",{name:"Add unit"})).toHaveCount(role==="admin"?1:0)
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy()
 await page.getByText("Sign out").click()
 await expect(page.getByLabel("Username")).toBeVisible()
 })
}
