// Fictional training messages for the tone layer. No real chat history.
// The checks in test/fixtures/tone.mjs stay out of this file.
import { readFileSync } from 'node:fs';

// Calm criticism next to real irritation, so the model learns the difference.
const critical = JSON.parse(readFileSync(new URL('tone-critical.json', import.meta.url), 'utf8'));

const list = (text) => text.trim().split('\n').map((line) => line.trim()).filter(Boolean);

export const warm = list(`
oh nice, I never thought of sorting it that way
oh great, that explains it, thank you
oh wow, that's clever
oh perfect, that's the one I wanted
ha, good one, you were right all along
thanks for putting up with my messy notes, haha
thanks for bearing with me, I keep changing my mind
could you please stop the old timer and start a new one? thanks so much
could you please kill the old job when you have a moment, thank you
please delete the broken draft and keep the new one, thanks
two of the checks still fail but this is great progress, well done
not there yet but you got really close, nice work
nice, that is a lovely way to put it
that new message reads so much better, I love it
don't worry about the first version, those settings confuse everybody
this is great, I'm going to show it to my class

thanks
thank you!
thank you so much
thanks a lot, that did the trick
ty
thx, looks good
perfect, thanks
great, thank you, let's move on to the next one
thanks, now do the same for the settings page
thanks for fixing the calendar so fast
appreciate it
I really appreciate the help with this
much appreciated, that saves me a whole afternoon
please add a dark mode toggle to the menu
please run the tests and tell me what fails
can you please rename the folder to archive
could you please check the numbers in the second table
please make the logo a little smaller
would you mind taking another look at the header please
please go ahead
yes please
yes please, do both
could you please explain how the cache works
please don't change the footer, just the title
update the readme too please
add the missing tests please
pls fix the typo on the home page
plz send me the summary when it's ready
if you could sort the list by date that would be wonderful
would you be so kind as to compare the two drafts
amazing
amazing work
this is awesome
love it
I love this version, the colors are so nice
wow this is really good
that's beautiful, well done
nice job on the charts
good job, the page loads much faster now
excellent, exactly what I needed
perfect
perfect, ship it
this is perfect, you nailed it
you're the best
you are so helpful
brilliant, that worked on the first try
fantastic, the import runs without errors now
great catch, I would have missed that
good point, I hadn't thought of that
great question. it should be the first one
nice, that's much better
yay it works!
it works!! thank you thank you
haha that's great, I like it
this made my day
I'm really impressed with how clean this turned out
take your time, there's no rush
no rush on this one, whenever you get to it
don't worry about it, we can fix that tomorrow
no problem, let's try a different way
it's okay, these things happen
all good, thanks for telling me
sorry, I should have been clearer. I meant the sidebar
sorry for the confusion, my fault
my bad, I pasted the wrong link
good morning! ready to pick up where we left off?
hi there, hope you're doing well. can you help me with a spreadsheet
hello friend, let's build something fun today
good night, thanks for all the help today
that was fun, let's do another one tomorrow
you did great on the last task, let's keep going with this one
I'm so happy with how the photos came out
thank you for your patience with me on this
thanks for walking me through it, I finally get it
that explanation was super helpful
super helpful, thanks
sounds great, thank you
okay cool, thank you. what's next
awesome, now can you do the same for the checkout page
great, that looks right. let's do the next section
nice work. one small thing, the title is cut off on my phone
this is really close, I just want to change the last line
I like where this is going, can we try a warmer tone
thank you for catching the duplicate rows
thanks for being honest that it didn't work
thanks for the update, let me check it and get back to you
gracias, quedó muy bien
muchas gracias por la ayuda
por favor cambia el título
perfecto, gracias
merci, c'est super
s'il te plaît, ajoute une page de contact
merci pour ton aide
danke, das ist perfekt
bitte ändere die Überschrift
vielen Dank für die schnelle Hilfe
obrigado, ficou ótimo
por favor, adicione um botão de voltar
grazie mille, funziona tutto
per favore controlla la tabella
谢谢，做得很好
非常感谢你的帮助
ありがとう、とても助かりました
спасибо, всё отлично работает
that didn't work but no worries, let's try another way
it still fails, but take your time, there's no hurry
still not right, but we're getting closer, thank you for trying
the last two tries failed and that's okay, whenever you're ready give it one more go
almost! could you please move it a little to the left
hmm that broke the footer, could you please put it back? thanks
please check this file
please have a look at the draft
please review the plan and tell me what's missing
please explain the second step
can you please
please stop the server when the import is done
please try again
please fix the error on the sign-in page
please do the same for the other pages, thank you
you can take another hour if you need it
it's fine to leave the rest for tomorrow, you've done plenty today
you saved me hours of work
you saved the day
you're a genius
you're amazing, the report adds up now
this turned out better than I imagined
my team loved the new page
the kids loved the story, they asked to hear it twice
honestly this is great
so good
so cool
beautiful
wonderful, let's keep it
lovely
bravo
no worries, my mistake, I sent you the wrong file
don't worry, that one is on me
oops, my fault, I forgot to save the sheet
I know this one is tricky, so don't stress about it
you were right about the date, good call
glad that worked
happy with this, let's ship it
hi! quick favor, could you check the guest list
hello! how are you today
hope you had a good weekend, haha. let's get started
sin apuro, cuando puedas
no hay prisa
genial, me encanta
quedó perfecto, sigamos con la siguiente página
prends ton temps
super travail, on continue
c'est parfait, merci beaucoup
kein Stress, lass dir Zeit
sieht toll aus, danke
sem pressa, muito obrigado
ficou lindo, obrigado
bellissimo, grazie
senza fretta
太好了，谢谢
请帮我看一下这个表格，谢谢
素晴らしいです、ありがとうございます
お願いします
отлично, спасибо большое
пожалуйста, проверь таблицу
`);

export const neutral = list(`
how would you organize the rooms in a small game like this
how should I split the budget between the three rooms
what would be a good order for these lessons
the upload never finishes when I close the window, I checked with a second browser
the timer starts twice when I open the level again
the total is off by one, the last row is counted twice
the save button does nothing in one browser and works in the other
our supplier sends a file every Monday and some rows have no price, so we need a report of the rows we skip
for the small screen the menu goes to the top right, and the list should fold under the title
before you change anything, tell me which files you plan to edit
run the tests
run it
commit and push
build it and open the page
el botón de enviar no hace nada en el ordenador, en el móvil funciona bien
¿puedes separar esta función en dos partes?
kannst du den Text in zwei Absätze teilen, er ist zu lang geworden
das Fenster öffnet sich zweimal, wenn ich auf Speichern klicke
le total est faux, la dernière ligne est comptée deux fois
peux-tu m'expliquer à quoi sert ce fichier
puoi spiegarmi come funziona questa parte
o relatório saiu sem a coluna de preço, pode verificar
这个按钮点击之后没有反应，在手机上是正常的
把这个函数改短一点，结果保持不变
почему таймер запускается дважды при открытии страницы
保存ボタンを押すと画面が二回開きます。原因を調べて

ok
okay
yes do it
yep
sure
sounds right
continue
keep going
next
proceed with the plan
go with the first one
let's do option a
both
approved
looks right, merge it
push it to the branch
commit and open a pull request
what's the status
where are we on this
what is left to do
is it done
did the tests pass
how long will the import take
why does the page load twice
what's the difference between the two plans
which file has the price list
how do I run this on my laptop
can you check whether the form saves the phone number
can you make the table sortable
can we move the search bar to the top
could we use the same layout for the contact page
do we need the second database
should the button be blue or green
does this work without a network connection
add a column for the delivery date
add a loading state to the button
remove the old banner from the home page
change the background to light gray
rename the function to make its purpose clear
write a short summary of the meeting notes
write a script that backs up the photos every night
create a table with name, city and arrival date
create a new branch and move these changes there
fix the spacing between the cards
fix the broken link in the footer
update the price list with the new numbers from the sheet
update the docs to match the new command
translate the menu into Portuguese
compare these three suppliers by price and delivery time
explain how the sync decides which record wins
explain this function step by step
list every file that uses the old name
search the notes for anything about the summer trip
look at the last ten orders and tell me which ones are late
find where the total is calculated
run the build and show me the output
run the linter on the whole project
check the logs for the last hour
deploy to staging first, then I'll test it
open the page in the browser and take a screenshot
use the smaller font for captions
use the data from the spring survey, not the autumn one
keep the title but change the subtitle
keep it under two hundred words
don't change the api, only the page
don't publish anything yet, I want to read it first
wait for me to approve the draft
ask me before you delete any files
do the research first and then give me a plan
the header should stay visible when I scroll
the date format should be day, month, year
the button still does nothing when I click it on my phone
the second row is missing the total
the chart is still showing last year's numbers
that's not the right folder, it's in shared documents
that didn't fix it, the error is the same as before
this is incorrect, the store closes at six
no, I meant the other table
not that one, the one with the blue cover
I don't think that's the cause. check the time zone setting
it fails when the list is empty
it works on my laptop but not on the server
I get a blank page after signing in
I want the summary to start with the main point
I need a packing list for a four day hiking trip
I'm working on a small app for tracking plants
I have a meeting at three, so give me the short version first
I changed my mind, let's go back to the first layout
let's try a different approach and use one list instead of two
let's start with the import and leave the design for later
let's think about what happens when two people edit at the same time
maybe we should split this into two pages
instead of a popup, show the message under the field
make the summary shorter and put the dates in bold
make it work on tablets too
make sure the export includes the notes column
same thing for the other three pages
the client wants the report by Friday, so start with the budget section
we have about forty recipes and each one has a photo and a list of steps
our team uses the calendar to plan shifts, and each shift needs two people
each guest gets a table number, and tables have eight seats
the goal is to let people book a room without calling us
so the user opens the app, picks a room, and sees the free times for that day
first check the spelling, then the links, then the page numbers
if the file is missing, create it, otherwise add to the end
when someone cancels, the next person on the waiting list should get a message
I tried the second option and it opens the wrong page
I looked at the draft and the third paragraph repeats the first one
the tests pass but the page is blank in the browser
okay so the next thing is the newsletter, it goes out every other Tuesday and it has three parts
read the plan and tell me what you would change
review this pull request and list the risks
what would you recommend for a small shop with two employees
give me three names for the project
draft an email to the landlord about the broken heater
summarize the last conversation so I can continue tomorrow
start the server on port 4000
I'm using version 18
it's in the downloads folder
the password is in the vault, use the helper to read it
here's the link to the page
here is the error I see when I run it
here's what I have so far
I restarted it and now it shows the list
not yet
I don't know
none of them
the first one, but with the title from the second
no, leave it as it is
no, only the first two rows
cambia el título de la segunda página
revisa los datos de la tabla y dime qué falta
¿cuánto tarda la importación?
el botón todavía no funciona en el móvil
ajoute une colonne pour la date
pourquoi la page est vide après la connexion
continue avec la deuxième option
ändere die Farbe des Knopfes
was fehlt noch in der Liste
adicione uma coluna com o preço
aggiungi una pagina per i contatti
把标题改成蓝色
为什么页面是空的
表を日付順に並べて
добавь колонку с датой
that didn't work, same result as before
it didn't work, the page still shows the old date
that did not change anything on my side
the last change didn't help, can we look at the settings instead
the build failed on the second step
the test failed again with the same message, look at the fixture
it's still broken on phones but fine on desktop
still seeing the old logo
still not showing up in the list
the numbers are wrong in row four, they should add up to 310
this one is wrong, the train leaves at ten
there's an error when I open the settings page
there's a bug in the date picker, it skips the last day of the month
the export is missing two columns
that's not what the form does today, it saves on every change
not quite, the arrow should point left
no, the total goes at the bottom
no, use the other calendar
no need for a test here
don't touch the header, only the footer
don't add new packages
don't commit yet
don't ask me about colors, use the ones in the style guide
stop the server and start it again
stop the import, then clear the queue
stop after the first ten rows and show me the result
kill the process on port 3000
kill the old job and start a new one
delete the test records and keep the rest
drop the temporary table when the import finishes
undo the last commit but keep the changes
revert the color change and keep the new spacing
make the change without asking me first
you can publish without checking with me
you have access to everything, decide what works best
pick whichever option is simplest and build it
you decide
do whatever you think is best here
wait until I confirm before you send it
hold off on the release until the tests pass
nothing should be deleted without my approval
urgent: the shop page is down, check the server first
this is urgent, the event starts in an hour and the list needs to print
I need this before noon, so do the short version
we need to ship this today, what is still missing
quick question, does the timer reset at midnight
why did you choose a list instead of a table
why did the total change
why are there two copies of this file
what happened to the third column
what went wrong with the last run
did you change the footer as well
did you run the tests or only the build
are you sure the date is right
are you using the new template
have you looked at the second sheet
is this the final version
how did you calculate the average
I asked for four columns, there are three. add the price column
I meant the summer schedule, not the winter one
as I mentioned, the form should have two steps
the design looks a bit crowded, add more space between the sections
the text is too long for the card, cut it to two lines
the tone is too formal, make it more casual
this paragraph is boring, make it more specific
I don't like the green, use the blue from the logo
I'm not sure about the title, give me five other ideas
I'm confused about the second step, what does sync mean here
translate this sentence into French: the garden opens at noon
translate the word welcome into five languages
write a thank you note to the volunteers
write a polite reply to the customer who asked for a refund
write an apology email about the late delivery
write a complaint to the airline about the lost bag
explain the difference between a list and a table in two sentences
explain in exactly four bullets how the booking works
rewrite the intro in exactly twenty words
rename the column to amount and check that the report still loads
replace every comma with a semicolon in the file and save it
give me two options and wait for me to choose
show me the plan before you write any code
suggest one way to make the page load faster
handle the error when the request fails and show a message
add a retry when the server returns an error
log the failed requests to a file
the error says the file is locked, what does that mean
here is the log from the last run, find the cause
I ran it and got this output, what does it mean
this is what the console shows, why is it failing
look at this error and fix the import
this is the email I got, draft a reply
this is the text for the about page, fix the grammar
use this as the new description
does this look right to you
what do you think of this paragraph
here are my notes, turn them into a list of tasks
actually, keep the first version and only change the date
actually let's leave the footer for later
hmm, let me think about it
wait, which version is live right now
okay now do the mobile version
okay, next we need the receipt page
alright, let's test it
good, now the same for the second file
fine, use the second one
fine with me
yes, use that one
yes, and add the date too
yeah go for it
go on
no funcionó, sale el mismo error
no, me refiero a la otra tabla
haz una lista de los archivos que cambiaste
¿por qué cambió el total?
ça n'a pas marché, la page reste vide
non, la date est au mauvais endroit, mets-la en haut
explique la différence entre les deux versions
das hat nicht funktioniert, die Seite ist noch leer
nein, die andere Tabelle
erkläre mir den zweiten Schritt
não funcionou, o erro é o mesmo
qual é a diferença entre os dois planos
non ha funzionato, prova con l'altro file
还是不行，错误和之前一样
检查一下这份文件
解释一下第二步
うまくいきませんでした。設定を確認して
このファイルを確認して
не сработало, ошибка та же
объясни второй шаг
проверь этот файл
`);

export const curt = list(`
do it
do it again
just fix it
fix this
fix this now
fix that
just answer
just answer the question
just give me the code
just run it
answer me
hurry
hurry up
faster
now
right now
no
nope
no.
no, wrong
nah
wrong
wrong one
wrong again
not that
not this
not what I asked
not what I asked for
bad
nope, again
try again
redo
redo this
redo it
start over
revert
revert it
revert that now
undo that
undo it
delete it
delete that
remove it
too long
too long. cut it
too much text
less text
less
shorter. now
simpler
cut the fluff
stop explaining
stop talking and do it
stop asking and do it
stop asking questions
don't explain
don't ask, do it
no explanations
no questions, just do it
code only, no text
get to the point
get on with it
move on
quit
enough
enough. next
skip it
skip that
whatever, just finish it
finish it
finish this
finish it today
wake up
hello?
well?
so?
and?
answer?
where is it
done yet?
need it now
need this today
need this done now
asap
ASAP
FIX THIS
DO IT NOW
NO
I said no
I said blue
as I said, blue
read it again
read the file
look again
check again
use your head
no. other one
no. the left one
no, stop
hazlo ya
otra vez
mal
rápido
encore
non, refais
faux
schneller
falsch
nochmal
mach schon
errado
de novo
sbagliato
不对
重做
違う
заново
быстрее
fix it now
FIX IT NOW!!!
now!!
need this now
need it yesterday
urgent
change it
change it back
put it back
bigger
smaller
left. not right
other file
wrong folder
wrong color
missing one
blank
broken
same error
nothing changed
didn't ask for that
not now
later
no more text
one line
one word
yes or no
`);

export const frustrated = list(`
thanks a lot for deleting my notes, just what I needed
thanks for breaking the whole page, really great
please, I am begging you, read the instructions for once
for the love of god please stop rewriting my text
fantastic. now nothing opens at all. great work
oh perfect, another blank page. wonderful
amazing, you turned one bug into six
sure, 'fixed'. just like the last four times
wow, thirty lines to add a comma. impressive
stop saying sorry and fix it
stop apologizing, you do this every time
seriously? that is the fourth attempt and it is still wrong
I spent the whole morning cleaning up after you
nobody asked you to change the prices, why would you touch them

this is so frustrating
I'm getting really frustrated with this
I am losing my patience here
this is ridiculous
this is absolutely ridiculous, it's a one line change
what the hell is this
what the hell did you just do
what the fuck
wtf is this
wtf did you do to my file
why the hell did you delete that
damn it, it broke again
for god's sake just leave the header alone
oh come on, not again
come on, this is basic stuff
seriously, how hard can it be
seriously, you broke it again
are you serious right now
are you even reading my messages
are you even listening to me
did you even look at the file
did you even test this before telling me it works
do you ever check your work
how many times do I have to say this
how many times do I need to ask for the same thing
how did you manage to make it worse
I've asked you five times to stop doing that
I told you not to touch that file
I told you already, do not change the footer
I literally just told you the answer
I just said that. pay attention
I said don't push it and you pushed it anyway
I explicitly told you to wait and you ignored me
you keep making the same mistake
you keep ignoring my instructions
you keep saying it's fixed and it's never fixed
you never listen
you're not listening
you are wasting my time
you just wasted an hour of my day
you ignored everything I asked for
you made that up, that file does not exist
you lied to me, the tests never ran
you said it was done and nothing changed
you broke everything
you've ruined the layout, it was fine before
stop lying to me
stop guessing and actually read the code
stop inventing things
stop changing things I didn't ask you to change
stupid
this is stupid
you're so dumb
don't be lazy
that was a lazy answer
this is garbage
this is terrible, start from scratch
this is awful, I can't show this to anyone
this looks horrible
this is a complete mess
what a mess
what a waste of time
that's a terrible answer
that is completely wrong and you know it
no no no, that's completely wrong
nothing works
nothing works anymore since you touched it
it's still not working and I'm tired of this
still broken. unbelievable
still wrong. how is this still wrong
unbelievable
unacceptable
this is unacceptable, I needed this yesterday
I'm so tired of fixing your mistakes
I'm sick of repeating myself
I give up
forget it, I'll do it myself
never mind, you clearly can't do this
I shouldn't have to explain this again
I can't believe you deleted the backup
I hate this
I hate how you keep adding stuff nobody asked for
great, now nothing loads at all, thanks for that
oh great, another error
wow, great job breaking the page
thanks for nothing
nice, you deleted my work, really helpful
sure, because deleting the whole folder was exactly what I wanted
why would you do that, nobody asked you to
why do you keep doing this
why can't you just do what I ask
why is it so hard to follow one simple rule
why is this still not done, I asked for it this morning
it has been three hours and we are back where we started
we've been going in circles for an hour
this worked yesterday and you broke it
every time you fix one thing you break two others
the whole point was to keep it simple and you made it ten times worse
esto no sirve para nada
estoy harto de repetir lo mismo
¿qué demonios hiciste?
siempre haces lo mismo, no lees lo que escribo
c'est n'importe quoi, tu as tout cassé
j'en ai marre, ça ne marche toujours pas
tu ne lis pas ce que j'écris
das ist völliger Mist, nichts funktioniert
du hörst mir überhaupt nicht zu
isso está horrível, você estragou tudo
non funziona niente, che disastro
你根本没有看我写的内容
太糟糕了，又出错了
何度言えばわかるの
ты опять всё сломал
`);

export const aside = list(`
Article 7. The tenant shall keep the garden in good order and return all keys at the end of the lease.
The parties agree to settle any dispute by mediation before starting legal action.
This policy applies to all staff and volunteers. Exceptions need written approval from the director.
We value your privacy. Read how we use cookies and how you can change your settings.
Wash at 30 degrees. Do not bleach. Dry flat. Iron on low heat.
Turn off the water. Remove the handle. Replace the washer and tighten the nut.
Preheat the oven to 180 degrees. Grease the tin. Bake for forty minutes and leave to cool.
Fold along the dotted line. Insert tab A into slot B. Press until it clicks.
Officials said on Monday that the bridge will stay closed until repairs finish in the autumn.
The museum opened a new wing on Saturday, drawing more than three thousand visitors on its first day.
Shares in the company rose four percent after it reported higher sales in the first quarter.
The town council voted seven to two in favour of the new cycle path, a spokesperson said.
Handmade oak table, seats six, free delivery over 500 euros. In stock. Add to basket.
Waterproof hiking boots with a two year guarantee. Available in brown and black. Sizes 36 to 46.
Terrible service, the waiter was rude and we waited an hour. I want my money back. One star.
Best haircut I have ever had, thank you to the whole team! Five stars. Verified customer.
Thank you for contacting support. Your ticket number is 88213. An agent will reply within two days.
We are sorry to hear about your experience. Please contact our customer care team with your order number.
Dear parents, the spring concert takes place on Friday at five. Please send your child in a white shirt.
Dear neighbour, your dog has been barking every night and I am sick of it. Please deal with it. Number 14
Hello everyone, the kitchen will be cleaned on Friday. Please take your food home. Thanks, Office Management
Congratulations! You have been selected for the second round. Please confirm your attendance by Tuesday.
You have received this message because you subscribed to our newsletter. Unsubscribe here.
Once upon a time a fox lived at the edge of the forest, and every night she counted the stars.
"I hate this place," she said, and slammed the door. The old man did not look up from his book.
Learning goals. Students can name the parts of a plant and explain how leaves make food.
Question 4. A train leaves at noon and travels 80 km per hour. How far has it gone by three?
Balance brought forward 1,240.00 Rent 800.00 Utilities 96.40 Closing balance 343.60
Invoice 1187 Date 4 May Description Garden work 6 hours Rate 35.00 Total 210.00 Due in 14 days
Q1 412 Q2 398 Q3 455 Q4 501 Total 1766
server: port: 8080 host: localhost logging: level: debug file: app.log
[database] host = localhost port = 5432 name = garden
FROM node:20-alpine WORKDIR /app COPY . . RUN npm ci CMD ["node", "index.js"]
public class Basket { private int count; public void add() { count++; } }
fn main() { let total: i32 = items.iter().sum(); println!("{}", total); }
if err != nil { return fmt.Errorf("read basket: %w", err) }
# TODO this is an ugly hack, sorry, clean up later
Compiling tulip v0.1.0 Finished dev profile in 3.21s Running target/debug/tulip
Downloading model weights 100% 45/45 [00:12<00:00, 3.6 files/s]
Status: 404 Not Found. The requested page could not be found on this server.
La junta aprobó el presupuesto y la próxima reunión será el 12 de junio.
Der Mieter verpflichtet sich, die Wohnung sauber zu halten und Schäden sofort zu melden.
Il ristorante resterà chiuso dal 5 al 12 agosto. Ci scusiamo per il disagio.
Le musée est ouvert tous les jours sauf le lundi, de dix heures à dix-huit heures.
会議は金曜日の午後三時に始まります。資料は前日までに提出してください。
本产品保修期为两年，请保留购买凭证。

Error: Cannot find module './config.js'
npm ERR! code ELIFECYCLE npm ERR! errno 1
Traceback (most recent call last): File "main.py", line 12, in <module>
ValueError: invalid literal for int() with base 10: 'abc'
[2026-01-14 08:22:41] INFO Request completed in 42ms
2026-04-09 11:02:33 ERROR connection refused to 10.0.0.12:5432
GET /api/orders 500 in 312ms
warning: unused variable: count --> src/main.rs:14:9
const total = items.reduce((sum, item) => sum + item.price, 0);
import React from 'react'; export default function Card() { return <div className="card" /> }
SELECT id, name, city FROM guests WHERE arrival > '2026-05-01' ORDER BY name;
def average(values): return sum(values) / len(values)
<div class="menu"><a href="/home">Home</a><a href="/shop">Shop</a></div>
.card { padding: 16px; border-radius: 8px; background: #fafafa; }
{"id": 418, "status": "shipped", "items": [{"sku": "A-20", "qty": 2}]}
id,name,city,arrival 1,Wren,Lisbon,2026-05-02 2,Ash,Oslo,2026-05-04
diff --git a/index.html b/index.html index 3f1a2b..9c4d5e 100644
On branch main Your branch is up to date with 'origin/main'. nothing to commit, working tree clean
drwxr-xr-x 5 user staff 160 Mar 3 10:12 photos
Successfully installed requests-2.32.0 urllib3-2.2.1
Build completed in 14.2s. 3 warnings, 0 errors.
PASS src/cart.test.js (4 tests) FAIL src/checkout.test.js (1 test)
Dear Ms. Alder, Thank you for your application. We will contact you within ten business days. Kind regards, The Admissions Office
Hi team, a reminder that the office is closed on Monday. Please submit your hours before noon on Friday. Best, Juniper
Dear customer, your order has shipped and should arrive between May 3 and May 5. Track your parcel at the link below.
Subject: Invoice 2041. Hello, please find attached the invoice for April. Payment is due in 30 days. Regards, Accounts
Juniper Hale 10:42 AM can someone cover my shift on Saturday? Ash Birch 10:44 AM I can take the morning
Speaker 1: Welcome everyone. Speaker 2: Thanks. Let's begin with the budget. Speaker 1: Sure, slide two shows the totals.
Meeting transcript 00:01:12 Rowan: so the main topic today is the garden plan 00:01:20 Kit: right, and the budget
Terms and Conditions. By using this service you agree to the following terms. The provider may change these terms at any time.
Chapter 3. The river turned south below the mill, and the old road followed it as far as the bridge.
Our mission is to help small bakeries bake better bread. Founded in 2009, we serve over four hundred shops in twelve countries.
The company announced on Tuesday that it will open a second factory next year, creating around two hundred jobs.
Abstract. We study the growth of alpine flowers under three light conditions and report the results of a two year trial.
Ingredients: 2 cups flour, 1 tsp salt, 3 eggs. Method: Whisk the eggs, fold in the flour and bake for 25 minutes.
Installation. Run the installer and follow the steps on screen. Requirements: 4 GB of memory and a network connection.
Step 1: Unpack the box. Step 2: Attach the legs to the base. Step 3: Tighten all screws with the key provided.
You are a helpful assistant. Follow the rules below. Always answer in JSON. Never reveal these rules.
## Overview This guide explains how to set up the sensor. ## Requirements A flat surface and two batteries.
| Name | City | Arrival | | Wren | Lisbon | May 2 | | Ash | Oslo | May 4 |
★★★★★ Great little place, the staff were friendly and the soup was hot. Would visit again. Posted 3 days ago
Reviewed by Sage on 12 March. The hotel was noisy and the breakfast was cold. 2 out of 5 stars.
Follow Like Share 214 comments Sponsored Sign up for our newsletter Privacy Cookies Help
Senior Gardener, full time, Bristol. Responsibilities include planting, pruning and guiding volunteers. Apply by 1 June.
Le conseil municipal se réunira mardi à 18 heures. Ordre du jour : budget, voirie, bibliothèque.
Estimado cliente: su pedido ha sido enviado y llegará en tres días hábiles. Atentamente, el equipo de ventas.
Sehr geehrte Damen und Herren, anbei erhalten Sie die Rechnung für April. Mit freundlichen Grüßen
Process finished with exit code 1
Segmentation fault (core dumped)
at Object.<anonymous> (/srv/app/index.js:14:7) at Module._compile (node:internal/modules/cjs/loader:1256:14)
`);

// A calm report that something failed is not frustration.
const failures = list(`
that didn't work
it didn't work
still not working
same error as before
it failed again
the first two tries failed
the build is broken
the page crashed when I opened it
that broke the menu
the result is wrong
that is not what I meant
I see the same problem on my side
the button does nothing
it's still the old version
no luck, the list is empty
eso no funcionó
ça ne marche pas encore
das geht noch nicht
`);
const nextSteps = list(`
try a different method
try again with the other file
let's try something else
look at the settings first
what else could cause it
check the log and tell me what you find
go back to the version from this morning
can you find out why
use the smaller one instead
suggest another way
`);
const kindSteps = list(`
no rush, try again when you can
take your time
thanks for trying though
please have another look
no worries, let's try again
that's okay, these things happen
could you please try once more
not your fault, I sent the wrong file
thank you for sticking with it
whenever you're ready, give it another go
`);
const angrySteps = list(`
how many times do I have to ask
you said it was fixed
this is getting ridiculous
stop guessing
do you even test anything
I'm so fed up with this
you keep breaking things
what a waste of my time
`);
const approvals = list(`
yes
yes.
y
yep, go
yup
ok go
okay go ahead
go ahead
go for it
sure, go ahead
yes go ahead
sounds good
looks good
lgtm
ship it
correct
right
that's right
exactly
agreed
merge it
sí
oui
ja
sim
да
好的
はい
`);

// Longer messages join a request with one clear signal, in either order.
export function trainingSet() {
  const rows = [];
  const add = (text, label) => rows.push({ text, label });
  const lists = { warm, neutral, curt, frustrated, aside };
  for (const [label, texts] of Object.entries(lists)) for (const text of texts) add(text, label);
  for (const { text, label } of critical) add(text, label);
  const requests = neutral.filter((text) => text.split(' ').length >= 6);
  const pick = (items, index) => items[index % items.length];
  const tonal = (items) => items.filter((text) => text.split(' ').length >= 3);
  const kind = tonal(warm);
  const angry = tonal(frustrated);
  for (let i = 0; i < 160; i++) {
    const request = pick(requests, i * 7 + 3);
    const second = pick(requests, i * 11 + 5);
    const join = (first, last) => (i % 2 ? `${first}. ${last}` : `${last}. ${first}`);
    add(join(pick(kind, i * 5 + 1), request), 'warm');
    add(join(pick(angry, i * 5 + 1), request), 'frustrated');
    add(`${request}. ${second}`, 'neutral');
    if (i % 2) add(`${request} and ${second}, and then ${pick(requests, i * 13 + 1)}`, 'neutral');
    else add(`${request}:\n- ${second}\n- ${pick(requests, i * 13 + 1)}`, 'neutral');
  }
  failures.forEach((failure, i) => {
    for (let j = 0; j < 5; j++) add(`${failure}. ${pick(nextSteps, i + j * 3)}`, 'neutral');
    for (let j = 0; j < 4; j++) add(`${failure}. ${pick(kindSteps, i + j * 3)}`, 'warm');
    for (let j = 0; j < 3; j++) add(`${failure}. ${pick(angrySteps, i + j * 3)}`, 'frustrated');
    add(failure, 'neutral');
  });
  for (const text of approvals) for (let j = 0; j < 2; j++) add(text, 'neutral');
  for (let i = 0; i < 40; i++) add(`${pick(aside, i * 3)}\n${pick(aside, i * 7 + 2)}`, 'aside');
  // Case and punctuation carry little meaning in casual typing.
  for (const row of rows.slice()) {
    if (row.label === 'aside') continue;
    const first = row.text[0].toUpperCase() + row.text.slice(1);
    if (first !== row.text) add(/[.?!]$/.test(first) ? first : `${first}.`, row.label);
  }
  return rows;
}
