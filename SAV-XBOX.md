# Tester une manette Xbox en magasin

1. Sur le PC, ouvrez la page dans Chrome ou Edge. Branchez une seule manette avec un câble USB de données. Cliquez sur **Tester une manette Xbox**, puis appuyez sur A.
2. Vérifiez la manette sélectionnée et choisissez son modèle. Windows peut donner le même nom à plusieurs modèles. Si plusieurs manettes sont visibles, sélectionnez celle du client et vérifiez que les touches correspondent au dessin.
3. Ouvrez **Test rapide**. En USB, vérifiez que le connecteur reste stable. En sans-fil, cliquez sur **Passer**.
4. Appuyez puis relâchez trois fois chaque commande, sauf Vue, Menu, LS et RS qui nécessitent un seul appui. LS et RS sont les clics des sticks. Enfoncez LT et RT à fond, puis relâchez complètement. Vérifiez les butées des modèles Elite. Le dessin passe de l’orange au bleu puis au vert. Une fois les 16 commandes validées, le test passe aux sticks.
5. Faites deux tours lents en butée avec chaque stick. Posez la manette et cliquez sur **Mesurer la dérive au repos**. Ne touchez plus la manette pendant trois secondes. Gardez cette fenêtre active. Vérifiez les deux relevés avant de valider.
6. Sur les appareils compatibles, le test des gâchettes fait vibrer LT puis RT. Si le navigateur ne propose pas cet effet, le test est ignoré et son résultat reste « Non testé ». Les deux moteurs des poignées sont testés séparément. Vérifiez ensuite le voyant Xbox sur la manette.
7. Branchez le casque à la manette puis choisissez ce casque en sortie et son micro en entrée par défaut dans Windows. Baissez le volume et lancez la tonalité gauche puis droite. Le micro ne s’active que sur demande, pendant huit secondes au maximum. Vérifiez son nom et le niveau sonore. Si Windows utilise le micro du PC ou une autre sortie, passez le contrôle concerné.
8. Si une commande ne répond pas, cliquez sur **Échec**, sélectionnez les touches ou les sticks concernés et confirmez. Ouvrez **Rapport SAV (PDF)**. Vérifiez les défauts, scannez le code produit, relevez le numéro de série et complétez la décision. Téléchargez le PDF avant de quitter.

## Raccourcis et corrections

- X valide, A indique un échec, B passe une étape et Y revient à la précédente. Pendant le test des boutons, maintenez la touche pendant 0,4 seconde pour utiliser le raccourci. Les appuis courts servent à tester les touches.
- **Recommencer** réinitialise l’étape. **Reprendre les tests ignorés** rouvre les contrôles passés. La fermeture de la fenêtre conserve les résultats.
- Les décisions du test rapide priment sur les estimations de la page Diagnostic. Un contrôle passé reste « Non testé ». Les corrections manuelles du rapport sont conservées.
- **Refaire les tests** réinitialise les mesures du dossier. **Nouvelle manette** efface le dossier et les mesures. Après une déconnexion, les résultats restent consultables sans être associés à la prochaine manette.

## Afficher les mesures

- **Normal** montre les positions des deux sticks. Les valeurs LX et LY correspondent au stick gauche, RX et RY au stick droit.
- **Zoom ×10** agrandit les mouvements près du centre. **Vérifier la circularité** colore les secteurs parcourus et affiche le même écart moyen que le PDF à partir de 90 % de couverture. Le changement de vue conserve les relevés.
- **Debug** donne la valeur actuelle et le maximum de chaque commande. **Rapport SAV (PDF)** reprend les mesures de la session en cours, y compris depuis le test rapide.

## Matériel et capteurs

Le schéma représente une Xbox Series X|S. Indiquez le modèle réellement testé. La manette Series standard n’a pas de gyroscope. Pour ce modèle, le rapport indique « Non applicable » et le parcours ignore cette étape. Pour les autres modèles, le mode Xbox n’a pas accès aux mouvements. Il ne faut pas assimiler le déplacement d’un stick à la rotation de la manette.

## Interpréter le rapport

Les données sont celles du navigateur. Les pilotes peuvent appliquer un filtrage ou une zone morte. Un résultat proposé reste modifiable. Ces repères servent au tri en magasin et ne constituent pas des tolérances Microsoft.

- Hors test rapide, chaque groupe requiert un appui puis un relâchement sur toutes ses touches. Deux appuis espacés de moins de 100 ms demandent une vérification. La course attendue d’une gâchette va jusqu’à au moins 95 % avec retour à 5 % ou moins.
- Chaque tour est divisé en 72 secteurs de 5°. La mesure conserve le rayon maximal de chaque secteur atteint au-delà de la mi-course. L’écart circulaire est la moyenne des distances absolues à un rayon de 100 % sur les secteurs remplis. Il faut couvrir au moins 90 % des secteurs.
- La dérive est la distance au centre de la position moyenne au repos. Le pic est la distance maximale au repos. Refaire le contrôle si la dérive atteint 6 %, le pic 10 %, l’écart circulaire 20 % ou si le rayon d’un secteur couvert reste inférieur à 85 %.
- En cas d’alerte, un contrôle automatique reste « Non testé » jusqu’à validation par le vendeur. Les tirets dans les mesures indiquent des valeurs indisponibles. Un bouton non essayé et une commande défaillante peuvent produire le même relevé.
- Le mode Xbox utilise uniquement la disposition standard de la Gamepad API. Aucune écriture de calibration. Le bouton Xbox, le partage et les palettes ne sont pas évalués séparément. La batterie et le numéro de série ne sont pas lus. Contrôler séparément la prise casque et le connecteur USB. Le modèle sélectionné n’atteste pas de la compatibilité matérielle.

## Vérification technique

Exécuter `node --test tests/*.test.js` puis `npm run build:prod`. Avant utilisation en magasin, contrôler le fonctionnement avec une manette connue et vérifier le code-barres d'un PDF imprimé avec la douchette du comptoir. Les sources adaptées sous licence MIT sont détaillées dans [CREDITS.md](CREDITS.md).
