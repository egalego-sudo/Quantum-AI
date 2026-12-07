# QUANTUM AI — Independent bilingual benchmark review worksheet

**Benchmark:** reasoning-benchmark-v2.jsonl  
**Scope:** 37 matched Hindi/English pairs (74 prompts)  
**Use:** Human review only. Do not treat this worksheet as approval until two independent reviewers complete and sign it.

## Reviewer instructions

For every pair, independently:
- Compare meaning, assumptions, numbers, units, scope and expected response format.
- Solve the question and verify the reference answer.
- Judge Hindi naturalness, grammar, terminology and ambiguity.
- Mark each dimension as `PASS`, `CORRECT`, or `REJECT`; add a proposed correction and rationale where needed.
- Do not coordinate decisions before each reviewer records an initial result.

A pair is not approved merely because both prompts look similar. Any correction requires a new dataset revision, validation and re-review.

## Item-level review

| Pair | Hindi prompt / reference | English prompt / reference | Reviewer 1: translation / answer / clarity / decision | Reviewer 2: translation / answer / clarity / decision | Notes / correction |
|---|---|---|---|---|---|
| logic-01 | निर्देशानुसार उत्तर दें: सभी गौरैयाँ पक्षी हैं। क्या हर गौरैया पक्षी है? **[हाँ]** | Answer as requested: All sparrows are birds. Is every sparrow a bird? **[Yes]** | Pending | Pending |  |
| logic-02 | निर्देशानुसार उत्तर दें: सभी वर्ग आयत हैं। कोई भी आयत वृत्त नहीं है। क्या कोई वर्ग वृत्त हो सकता है? **[नहीं]** | Answer as requested: All squares are rectangles. No rectangle is a circle. Can any square be a circle? **[No]** | Pending | Pending |  |
| logic-03 | निर्देशानुसार उत्तर दें: A की लंबाई B से अधिक है और B की लंबाई C से अधिक है। किसकी लंबाई सबसे अधिक है? **[A]** | Answer as requested: A is longer than B, and B is longer than C. Who is longest? **[A]** | Pending | Pending |  |
| logic-04 | निर्देशानुसार उत्तर दें: कोई घटना असंभव है। उसकी प्रायिकता क्या होगी? 0 से 1 तक (दोनों सहित) संख्या लिखें। **[0]** | Answer as requested: An event is impossible. What is its probability? Give a number from 0 through 1, inclusive. **[0]** | Pending | Pending |  |
| logic-05 | निर्देशानुसार उत्तर दें: हर अगली संख्या पिछली संख्या की दोगुनी है। अगली संख्या क्या होगी: 2, 4, 8, 16, ...? **[32]** | Answer as requested: Each term is twice the previous term. What number comes next: 2, 4, 8, 16, ...? **[32]** | Pending | Pending |  |
| mathematics-01 | निर्देशानुसार उत्तर दें: 18 + 24 कितना है? **[42]** | Answer as requested: What is 18 + 24? **[42]** | Pending | Pending |  |
| mathematics-02 | निर्देशानुसार उत्तर दें: 9 को 7 से गुणा करने पर कितना होगा? **[63]** | Answer as requested: What is 9 multiplied by 7? **[63]** | Pending | Pending |  |
| mathematics-03 | निर्देशानुसार उत्तर दें: 120 का 25 प्रतिशत कितना है? **[30]** | Answer as requested: What is 25 percent of 120? **[30]** | Pending | Pending |  |
| mathematics-04 | निर्देशानुसार उत्तर दें: यदि 5x = 35 है, तो x कितना है? **[7]** | Answer as requested: If 5x = 35, what is x? **[7]** | Pending | Pending |  |
| mathematics-05 | निर्देशानुसार उत्तर दें: एक आयत की लंबाई 8 सेमी और चौड़ाई 4 सेमी है। उसका क्षेत्रफल वर्ग सेंटीमीटर में कितना है? **[32]** | Answer as requested: A rectangle is 8 cm long and 4 cm wide. What is its area in square centimetres? **[32]** | Pending | Pending |  |
| mathematics-06 | निर्देशानुसार उत्तर दें: एक निष्पक्ष सिक्का एक बार उछाला जाता है। चित आने की प्रायिकता क्या है? सरलतम भिन्न लिखें। **[1/2]** | Answer as requested: A fair coin is tossed once. What is the probability of heads? Give a simplified fraction. **[1/2]** | Pending | Pending |  |
| mathematics-07 | निर्देशानुसार उत्तर दें: 144 का धनात्मक वर्गमूल क्या है? **[12]** | Answer as requested: What is the positive square root of 144? **[12]** | Pending | Pending |  |
| mathematics-08 | निर्देशानुसार उत्तर दें: एक वस्तु की कीमत ₹500 है। कीमत में 10 प्रतिशत की कमी की जाती है। नई कीमत कितने रुपये होगी? **[450]** | Answer as requested: An item costs ₹500. Its price is reduced by 10 percent. What is the new price in rupees? **[450]** | Pending | Pending |  |
| mathematics-09 | निर्देशानुसार उत्तर दें: एक मात्रा को 3:5 के अनुपात में बाँटा जाता है। कुल मात्रा 40 है। छोटा हिस्सा कितना होगा? **[15]** | Answer as requested: A quantity is divided in the ratio 3:5. The total is 40. What is the smaller share? **[15]** | Pending | Pending |  |
| mathematics-10 | निर्देशानुसार उत्तर दें: 2/3 + 1/6 का मान निकालें। सरलतम भिन्न लिखें। **[5/6]** | Answer as requested: Calculate 2/3 + 1/6. Give the simplified fraction. **[5/6]** | Pending | Pending |  |
| mathematics-11 | निर्देशानुसार उत्तर दें: एक आयत की लंबाई 9 सेमी और चौड़ाई 4 सेमी है। उसका परिमाप सेंटीमीटर में कितना है? **[26]** | Answer as requested: A rectangle has length 9 cm and width 4 cm. What is its perimeter in centimetres? **[26]** | Pending | Pending |  |
| mathematics-12 | निर्देशानुसार उत्तर दें: 0.75 को सरलतम रूप में भिन्न के रूप में लिखें। **[3/4]** | Answer as requested: Write 0.75 as a fraction in simplest form. **[3/4]** | Pending | Pending |  |
| arithmetic-01 | निर्देशानुसार उत्तर दें: 12 को 3 से भाग देने पर क्या मिलेगा? **[4]** | Answer as requested: What is 12 divided by 3? **[4]** | Pending | Pending |  |
| arithmetic-02 | निर्देशानुसार उत्तर दें: 2, 4 और 6 का औसत क्या है? **[4]** | Answer as requested: What is the mean of 2, 4, and 6? **[4]** | Pending | Pending |  |
| arithmetic-03 | निर्देशानुसार उत्तर दें: 7 को 8 से गुणा करें और फिर 6 घटाएँ। **[50]** | Answer as requested: Calculate 7 multiplied by 8, then subtract 6. **[50]** | Pending | Pending |  |
| arithmetic-04 | निर्देशानुसार उत्तर दें: 5 डिब्बों में प्रत्येक में 12 पेंसिल हैं। यदि 17 पेंसिल निकाल दी जाएँ, तो कितनी पेंसिल बचेंगी? **[43]** | Answer as requested: There are 5 boxes with 12 pencils in each box. If 17 pencils are removed, how many remain? **[43]** | Pending | Pending |  |
| physics-01 | निर्देशानुसार उत्तर दें: एक वाहन 3 घंटे में 150 किलोमीटर चलता है। उसकी औसत गति km/h में कितनी है? **[50]** | Answer as requested: A vehicle travels 150 kilometres in 3 hours. What is its average speed in km/h? **[50]** | Pending | Pending |  |
| physics-02 | निर्देशानुसार उत्तर दें: 2 kg द्रव्यमान की वस्तु में 4 m/s² का त्वरण है। उस पर कुल बल न्यूटन में कितना है? **[8]** | Answer as requested: A 2 kg object accelerates at 4 m/s². What net force acts on it in newtons? **[8]** | Pending | Pending |  |
| physics-03 | निर्देशानुसार उत्तर दें: एक नमूने का द्रव्यमान 200 g और आयतन 50 cm³ है। उसका घनत्व g/cm³ में कितना है? **[4]** | Answer as requested: A sample has mass 200 g and volume 50 cm³. What is its density in g/cm³? **[4]** | Pending | Pending |  |
| chemistry-01 | निर्देशानुसार उत्तर दें: H2O के एक अणु में कुल कितने परमाणु होते हैं? **[3]** | Answer as requested: How many atoms are present in one molecule of H2O? **[3]** | Pending | Pending |  |
| chemistry-02 | निर्देशानुसार उत्तर दें: CO2 के एक अणु में कुल कितने परमाणु होते हैं? **[3]** | Answer as requested: How many atoms are present in one molecule of CO2? **[3]** | Pending | Pending |  |
| biology-01 | निर्देशानुसार उत्तर दें: DNA के सामान्य base pairing में एडेनिन के साथ कौन-सा क्षार जुड़ता है? एक शब्द में उत्तर दें। **[थाइमिन]** | Answer as requested: In standard DNA base pairing, which base pairs with adenine? Answer with one word. **[Thymine]** | Pending | Pending |  |
| biology-02 | निर्देशानुसार उत्तर दें: प्रकाश संश्लेषण के दौरान हरे पौधे कौन-सी गैस छोड़ते हैं? एक शब्द में उत्तर दें। **[ऑक्सीजन]** | Answer as requested: Which gas is released by green plants during photosynthesis? Answer with one word. **[Oxygen]** | Pending | Pending |  |
| astronomy-01 | निर्देशानुसार उत्तर दें: प्रकाश-वर्ष दूरी मापता है या समय? एक शब्द में उत्तर दें। **[दूरी]** | Answer as requested: Does a light-year measure distance or time? Answer with one word. **[Distance]** | Pending | Pending |  |
| astronomy-02 | निर्देशानुसार उत्तर दें: पृथ्वी को सूर्य की एक परिक्रमा पूरी करने में लगभग कितना समय लगता है? वर्षों में उत्तर दें। **[1]** | Answer as requested: Approximately how long does Earth take to complete one orbit around the Sun? Answer in years. **[1]** | Pending | Pending |  |
| computer_science-01 | निर्देशानुसार उत्तर दें: n तत्वों की असॉर्टेड सूची में हर तत्व को एक बार जाँचने की worst-case समय जटिलता क्या है? Big-O notation में उत्तर दें। **[O(n)]** | Answer as requested: What is the worst-case time complexity of scanning every item once in an unsorted list of n items? Answer in Big-O notation. **[O(n)]** | Pending | Pending |  |
| computer_science-02 | निर्देशानुसार उत्तर दें: n तत्वों की sorted array पर binary search की worst-case समय जटिलता क्या है? Big-O notation में उत्तर दें। **[O(log n)]** | Answer as requested: What is the worst-case time complexity of binary search on a sorted array of n items? Answer in Big-O notation. **[O(log n)]** | Pending | Pending |  |
| computer_science-03 | निर्देशानुसार उत्तर दें: SQL में GROUP BY से पहले पंक्तियों को फ़िल्टर करने के लिए कौन-सा clause उपयोग होता है? केवल clause का नाम लिखें। **[WHERE]** | Answer as requested: In SQL, which clause filters rows before GROUP BY? Answer with the clause name only. **[WHERE]** | Pending | Pending |  |
| programming-01 | निर्देशानुसार उत्तर दें: Python में items नाम की सूची के तत्वों की संख्या बताने वाला built-in function कौन-सा है? Function call लिखें। **[len(items)]** | Answer as requested: In Python, which built-in function returns the number of elements in a list named items? Give the function call. **[len(items)]** | Pending | Pending |  |
| programming-02 | निर्देशानुसार उत्तर दें: Python में items नाम की गैर-खाली सूची का पहला तत्व पाने के लिए कौन-सा expression लिखेंगे? **[items[0]]** | Answer as requested: In Python, what expression accesses the first element of a non-empty list named items? **[items[0]]** | Pending | Pending |  |
| comprehension-01 | निर्देशानुसार उत्तर दें: मीरा के पास 14 पेंसिल हैं। वह 6 पेंसिल दे देती है। उसके पास कितनी पेंसिल बचती हैं? **[8]** | Answer as requested: Mira has 14 pencils. She gives away 6. How many pencils does she have left? **[8]** | Pending | Pending |  |
| comprehension-02 | निर्देशानुसार उत्तर दें: एक बस में 20 यात्री हैं। अगले स्टॉप पर 5 यात्री उतरते हैं और 3 चढ़ते हैं। अब बस में कितने यात्री हैं? **[18]** | Answer as requested: A bus has 20 passengers. At the next stop, 5 get off and 3 get on. How many passengers are on the bus now? **[18]** | Pending | Pending |  |

## Final sign-off

| Reviewer | Full name / GitHub account | Hindi-English competence / relevant experience | Date | Overall decision | Signature or review URL |
|---|---|---|---|---|---|
| Reviewer 1 | Pending | Pending | Pending | Pending | Pending |
| Reviewer 2 | Pending | Pending | Pending | Pending | Pending |

## Release gate

- [ ] Both reviewers independently completed all 37 rows.
- [ ] All corrections were applied to a new dataset revision.
- [ ] Validator and all tests pass on the corrected revision.
- [ ] A held-out split was frozen and its SHA-256 recorded.
- [ ] Contamination / overlap checks and intended-use approval are documented.
- [ ] Maintainer explicitly approved promotion to the evaluation manifest.

**Current status: NOT APPROVED.** This worksheet does not grant dataset rights, approve training use, or certify benchmark quality.
